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
import {
  PAYMENT_ACTOR_TYPE,
  PAYMENT_ATTEMPT_STATUS,
  PAYMENT_INITIATION_STATUS,
} from '../../domain/types/payment.types.js';
import {
  PAYMENT_CONFIG_PORT,
  PAYMENT_INITIATION_OPERATION_REPOSITORY_PORT,
  PAYMENT_OUTBOX_REPOSITORY_PORT,
  PAYMENT_SETTLEMENT_RECOVERY_REPOSITORY_PORT,
  type PaymentConfigPort,
  type PaymentInitiationOperationRepository,
  type PaymentOutboxRepository,
  type PaymentSettlementRecoveryRepository,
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
const RECONCILIATION_TX_RETRY_OPTIONS = {
  retry: {
    maxAttempts: 3,
    initialDelayMs: 20,
    maxDelayMs: 200,
  },
} as const;
const MAX_RECOVERY_ATTEMPTS = 8;

@Injectable()
export class PaymentReconciliationService {
  constructor(
    @Inject(PAYMENT_REPOSITORY_PORT)
    private readonly paymentRepository: PaymentRepository,
    @Inject(REFUND_REPOSITORY_PORT)
    private readonly refundRepository: RefundRepository,
    @Inject(PAYMENT_OUTBOX_REPOSITORY_PORT)
    private readonly outboxRepository: PaymentOutboxRepository,
    @Inject(PAYMENT_INITIATION_OPERATION_REPOSITORY_PORT)
    private readonly initiationOperationRepository: PaymentInitiationOperationRepository,
    @Inject(PAYMENT_SETTLEMENT_RECOVERY_REPOSITORY_PORT)
    private readonly settlementRecoveryRepository: PaymentSettlementRecoveryRepository,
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
    readonly appliedRecoveries: number;
    readonly escalatedInitiations: number;
    readonly escalatedAttempts: number;
    readonly reconciledAttempts: number;
    readonly escalatedRefunds: number;
    readonly reconciledRefunds: number;
    readonly durationMs: number;
  }> {
    const startedAtMs = Date.now();
    const now = this.clock.now();
    const config = this.configPort.getConfig();
    const staleBefore = new Date(
      now.getTime() - config.staleAttemptGraceSeconds * 1000,
    );

    // Step 0: Drain durable Phase-3 settlement recoveries (verified at gateway, DB apply interrupted).
    let appliedRecoveries = 0;
    const dueRecoveries =
      await this.settlementRecoveryRepository.findDuePending(
        now,
        RECONCILIATION_BATCH_SIZE,
      );
    for (const recovery of dueRecoveries) {
      try {
        await this.settlementService.applyPendingRecovery(recovery);
        appliedRecoveries += 1;
      } catch (error) {
        await this.settlementRecoveryRepository.markFailedRetry({
          attemptId: recovery.attemptId,
          failureCode:
            error instanceof Error ? error.name : 'SETTLEMENT_RECOVERY_FAILED',
          failureMessage: error instanceof Error ? error.message : null,
          nextRetryAt: new Date(
            now.getTime() + 60_000 * 2 ** Math.min(recovery.attempts, 6),
          ),
          maxAttempts: MAX_RECOVERY_ATTEMPTS,
          now,
        });
        this.logger.error('Failed applying pending settlement recovery', {
          event: 'payment.reconciliation_recovery_failed',
          paymentId: recovery.paymentId,
          attemptId: recovery.attemptId,
          errorType: error instanceof Error ? error.name : 'UnknownError',
        });
      }
    }

    // Step 1a: Escalate stale IN_PROGRESS initiation operations whose lease expired.
    let escalatedInitiations = 0;
    const staleOpIds =
      await this.initiationOperationRepository.findStaleInProgressIds(
        now,
        RECONCILIATION_BATCH_SIZE,
      );
    for (const opId of staleOpIds) {
      try {
        const escalatedOp = await this.transactionRunner.execute(async (tx) => {
          const lockedOp =
            await this.initiationOperationRepository.findByIdForUpdate(
              opId,
              tx,
            );
          if (
            !lockedOp ||
            lockedOp.status !== PAYMENT_INITIATION_STATUS.IN_PROGRESS ||
            !lockedOp.isLeaseExpired(now)
          ) {
            return false;
          }
          const lockedPayment = await this.paymentRepository.findByIdForUpdate(
            lockedOp.paymentId,
            tx,
          );
          const expectedOpVersion = lockedOp.version;
          const attempt =
            lockedPayment && lockedOp.finalAttemptId
              ? (lockedPayment.attempts.find(
                  (item) => item.id === lockedOp.finalAttemptId,
                ) ?? null)
              : null;

          if (!attempt) {
            lockedOp.markFailed({
              failureCode: 'STALE_INITIATION_NO_ATTEMPT',
              now,
            });
            await this.initiationOperationRepository.update(
              lockedOp,
              expectedOpVersion,
              tx,
            );
            return true;
          }

          if (
            attempt.status === PAYMENT_ATTEMPT_STATUS.SUCCEEDED ||
            attempt.status === PAYMENT_ATTEMPT_STATUS.EXCESS_SETTLED ||
            attempt.status === PAYMENT_ATTEMPT_STATUS.AWAITING_CUSTOMER
          ) {
            lockedOp.markCompleted({
              finalAttemptId: attempt.id,
              outcomeCode: attempt.status,
              now,
            });
            await this.initiationOperationRepository.update(
              lockedOp,
              expectedOpVersion,
              tx,
            );
            return false;
          }

          if (attempt.status === PAYMENT_ATTEMPT_STATUS.FAILED) {
            lockedOp.markFailed({
              finalAttemptId: attempt.id,
              failureCode: attempt.failureCode ?? 'ATTEMPT_FAILED_DEFINITIVE',
              now,
            });
            await this.initiationOperationRepository.update(
              lockedOp,
              expectedOpVersion,
              tx,
            );
            return false;
          }

          if (
            lockedPayment &&
            (attempt.status === 'INITIATION_PENDING' ||
              attempt.status === 'VERIFY_PENDING')
          ) {
            const expectedPaymentVersion = lockedPayment.version;
            lockedPayment.recordAttemptUnknown({
              attemptId: attempt.id,
              reasonCode: 'STALE_INITIATION_LEASE_EXPIRED',
              reasonMessage:
                'Initiation lease expired; escalated to unknown for reconciliation.',
              nextReconcileAt: now,
              actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
              now,
            });
            const events = lockedPayment.pullDomainEvents();
            await this.paymentRepository.update(
              lockedPayment,
              expectedPaymentVersion,
              tx,
            );
            await this.outboxRepository.enqueue(events, tx);
          }

          lockedOp.markRequiresReconciliation({
            finalAttemptId: attempt.id,
            reasonCode: 'STALE_INITIATION_LEASE_EXPIRED',
            now,
          });
          await this.initiationOperationRepository.update(
            lockedOp,
            expectedOpVersion,
            tx,
          );
          return true;
        }, RECONCILIATION_TX_RETRY_OPTIONS);

        if (escalatedOp) {
          escalatedInitiations += 1;
        }
      } catch (error) {
        this.logger.error('Failed escalating stale initiation operation', {
          event: 'payment.reconciliation_initiation_escalate_failed',
          initiationId: opId,
          errorType: error instanceof Error ? error.name : 'UnknownError',
        });
      }
    }

    let escalatedAttempts = 0;
    const staleCandidates =
      await this.paymentRepository.findStaleInFlightAttemptCandidates(
        staleBefore,
        RECONCILIATION_BATCH_SIZE,
        staleBefore,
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
            locked.expiresAt.getTime() +
              config.staleAttemptGraceSeconds * 1000 >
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

          if (attempt.initiationId) {
            const lockedOp =
              await this.initiationOperationRepository.findByIdForUpdate(
                attempt.initiationId,
                tx,
              );
            if (
              lockedOp &&
              lockedOp.status === PAYMENT_INITIATION_STATUS.IN_PROGRESS
            ) {
              const expectedOpVersion = lockedOp.version;
              lockedOp.markRequiresReconciliation({
                finalAttemptId: attempt.id,
                reasonCode: 'STALE_IN_FLIGHT_ATTEMPT',
                now,
              });
              await this.initiationOperationRepository.update(
                lockedOp,
                expectedOpVersion,
                tx,
              );
            }
          }
          return true;
        }, RECONCILIATION_TX_RETRY_OPTIONS);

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
    const attemptQueryNow = this.clock.now();
    const unknownCandidates =
      await this.paymentRepository.findUnknownAttemptCandidates(
        attemptQueryNow,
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

    let escalatedRefunds = 0;
    const staleProcessingRefundIds =
      await this.refundRepository.findStaleProcessingRefundIds(
        now,
        staleBefore,
        RECONCILIATION_BATCH_SIZE,
      );
    for (const refundId of staleProcessingRefundIds) {
      try {
        const res =
          await this.refundExecutionService.recoverStaleProcessingRefund(
            refundId,
            staleBefore,
          );
        if (res.escalated) {
          escalatedRefunds += 1;
        }
      } catch (error) {
        this.logger.error('Failed escalating stale processing refund', {
          event: 'payment.reconciliation_refund_stale_failed',
          refundId,
          errorType: error instanceof Error ? error.name : 'UnknownError',
        });
      }
    }

    let reconciledRefunds = 0;
    const refundQueryNow = this.clock.now();
    const unknownRefundIds =
      await this.refundRepository.findUnknownRefundIdsDueForReconciliation(
        refundQueryNow,
        RECONCILIATION_BATCH_SIZE,
      );
    for (const refundId of unknownRefundIds) {
      try {
        await this.refundExecutionService.reconcileUnknownRefund(refundId, {
          respectSchedule: true,
        });
        reconciledRefunds += 1;
      } catch (error) {
        this.logger.error('Failed reconciling unknown refund', {
          event: 'payment.reconciliation_refund_failed',
          refundId,
          errorType: error instanceof Error ? error.name : 'UnknownError',
        });
      }
    }

    const durationMs = Math.max(0, Date.now() - startedAtMs);
    if (
      appliedRecoveries > 0 ||
      escalatedInitiations > 0 ||
      escalatedAttempts > 0 ||
      reconciledAttempts > 0 ||
      escalatedRefunds > 0 ||
      reconciledRefunds > 0
    ) {
      this.logger.info('Payment reconciliation batch telemetry', {
        event: 'payment.reconciliation_batch_telemetry',
        appliedRecoveries,
        escalatedInitiations,
        escalatedAttempts,
        reconciledAttempts,
        escalatedRefunds,
        reconciledRefunds,
        durationMs,
      });
    }

    return {
      appliedRecoveries,
      escalatedInitiations,
      escalatedAttempts,
      reconciledAttempts,
      escalatedRefunds,
      reconciledRefunds,
      durationMs,
    };
  }
}
