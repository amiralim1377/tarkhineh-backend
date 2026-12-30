import { Inject, Injectable } from '@nestjs/common';

import {
  CLOCK,
  type Clock,
} from '../../../../shared/application/ports/clock.port.js';
import {
  LOGGER_PORT,
  type LoggerPort,
} from '../../../../shared/application/ports/logger.port.js';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../../../shared/application/ports/transaction-runner.port.js';
import { PAYMENT_ACTOR_TYPE } from '../../domain/types/payment.types.js';
import {
  PAYMENT_CONFIG_PORT,
  PAYMENT_OUTBOX_REPOSITORY_PORT,
  type PaymentConfigPort,
  type PaymentOutboxRepository,
} from '../ports/payment-supporting.ports.js';
import {
  PAYMENT_REPOSITORY_PORT,
  type PaymentRepository,
} from '../ports/payment.repository.port.js';
import {
  REFUND_REPOSITORY_PORT,
  type RefundRepository,
} from '../ports/refund.repository.port.js';
import { PaymentRefundExecutionService } from './payment-refund-execution.service.js';
import { PaymentSettlementService } from './payment-settlement.service.js';

const RECONCILIATION_BATCH_SIZE = 50;

@Injectable()
export class PaymentReconciliationService {
  constructor(
    @Inject(PAYMENT_REPOSITORY_PORT)
    private readonly paymentRepository: PaymentRepository,
    @Inject(REFUND_REPOSITORY_PORT)
    private readonly refundRepository: RefundRepository,
    @Inject(PAYMENT_OUTBOX_REPOSITORY_PORT)
    private readonly outboxRepository: PaymentOutboxRepository,
    @Inject(PAYMENT_CONFIG_PORT)
    private readonly configPort: PaymentConfigPort,
    @Inject(TRANSACTION_RUNNER)
    private readonly transactionRunner: TransactionRunner,
    private readonly settlementService: PaymentSettlementService,
    private readonly refundExecutionService: PaymentRefundExecutionService,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async runReconciliationBatch(): Promise<{
    readonly escalatedAttempts: number;
    readonly reconciledAttempts: number;
    readonly reconciledRefunds: number;
  }> {
    const now = this.clock.now();
    const config = this.configPort.getConfig();
    const staleBefore = new Date(
      now.getTime() - config.staleAttemptGraceSeconds * 1000,
    );

    let escalatedAttempts = 0;
    const staleCandidates =
      await this.paymentRepository.findStaleInFlightAttemptCandidates(
        staleBefore,
        RECONCILIATION_BATCH_SIZE,
      );

    for (const candidate of staleCandidates) {
      try {
        const escalated = await this.transactionRunner.execute(async (tx) => {
          const locked = await this.paymentRepository.findByIdForUpdate(
            candidate.paymentId,
            tx,
          );
          if (!locked) {
            return false;
          }
          const attempt = locked.requireAttempt(candidate.attemptId);
          if (
            attempt.status !== 'INITIATION_PENDING' &&
            attempt.status !== 'VERIFY_PENDING' &&
            attempt.status !== 'AWAITING_CUSTOMER'
          ) {
            return false;
          }
          // Only escalate AWAITING_CUSTOMER when payment deadline + grace has elapsed.
          if (
            attempt.status === 'AWAITING_CUSTOMER' &&
            locked.expiresAt.getTime() + config.staleAttemptGraceSeconds * 1000 >
              now.getTime()
          ) {
            return false;
          }

          const expectedVersion = locked.version;
          locked.recordAttemptUnknown({
            attemptId: attempt.id,
            reasonCode: 'STALE_IN_FLIGHT_ATTEMPT',
            reasonMessage:
              'Attempt exceeded grace window without confirmed outcome; scheduled for provider inquiry.',
            nextReconcileAt: now,
            actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
            now,
          });
          const events = locked.pullDomainEvents();
          await this.paymentRepository.update(locked, expectedVersion, tx);
          await this.outboxRepository.enqueue(events, tx);
          return true;
        });

        if (escalated) {
          escalatedAttempts += 1;
        }
      } catch (error) {
        this.logger.error('Failed escalating stale payment attempt', {
          event: 'payment.reconciliation_escalate_failed',
          paymentId: candidate.paymentId,
          attemptId: candidate.attemptId,
          errorType: error instanceof Error ? error.name : 'UnknownError',
        });
      }
    }

    let reconciledAttempts = 0;
    const unknownCandidates =
      await this.paymentRepository.findUnknownAttemptCandidates(
        now,
        RECONCILIATION_BATCH_SIZE,
      );
    for (const candidate of unknownCandidates) {
      try {
        await this.settlementService.verifyOrInquireAttempt({
          attemptId: candidate.attemptId,
          mode: 'INQUIRE',
          actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
        });
        reconciledAttempts += 1;
      } catch (error) {
        this.logger.error('Failed reconciling unknown payment attempt', {
          event: 'payment.reconciliation_attempt_failed',
          paymentId: candidate.paymentId,
          attemptId: candidate.attemptId,
          errorType: error instanceof Error ? error.name : 'UnknownError',
        });
      }
    }

    let reconciledRefunds = 0;
    const unknownRefundIds =
      await this.refundRepository.findUnknownRefundIdsDueForReconciliation(
        now,
        RECONCILIATION_BATCH_SIZE,
      );
    for (const refundId of unknownRefundIds) {
      try {
        await this.refundExecutionService.reconcileUnknownRefund(refundId);
        reconciledRefunds += 1;
      } catch (error) {
        this.logger.error('Failed reconciling unknown refund', {
          event: 'payment.reconciliation_refund_failed',
          refundId,
          errorType: error instanceof Error ? error.name : 'UnknownError',
        });
      }
    }

    return { escalatedAttempts, reconciledAttempts, reconciledRefunds };
  }
}
