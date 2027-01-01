import { Inject, Injectable, Optional } from '@nestjs/common';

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
  PAYMENT_ATTEMPT_STATUS,
  PAYMENT_STATUS,
} from '../../domain/types/payment.types.js';
import {
  PAYMENT_INITIATION_OPERATION_REPOSITORY_PORT,
  PAYMENT_OUTBOX_REPOSITORY_PORT,
  type PaymentInitiationOperationRepository,
  type PaymentOutboxRepository,
} from '../ports/payment-supporting.ports.js';
import {
  PAYMENT_REPOSITORY_PORT,
  type PaymentRepository,
} from '../ports/payment.repository.port.js';

const EXPIRATION_BATCH_SIZE = 100;
const EXPIRATION_TX_RETRY_OPTIONS = {
  retry: {
    maxAttempts: 3,
    initialDelayMs: 20,
    maxDelayMs: 200,
  },
} as const;

@Injectable()
export class PaymentExpirationService {
  constructor(
    @Inject(PAYMENT_REPOSITORY_PORT)
    private readonly paymentRepository: PaymentRepository,
    @Inject(PAYMENT_OUTBOX_REPOSITORY_PORT)
    private readonly outboxRepository: PaymentOutboxRepository,
    @Inject(TRANSACTION_RUNNER)
    private readonly transactionRunner: TransactionRunner,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
    @Optional()
    @Inject(PAYMENT_INITIATION_OPERATION_REPOSITORY_PORT)
    private readonly initiationOperationRepository?: PaymentInitiationOperationRepository,
  ) {}

  async expireDuePayments(): Promise<number> {
    const now = this.clock.now();
    const paymentIds =
      await this.paymentRepository.findExpiredPendingPaymentIds(
        now,
        EXPIRATION_BATCH_SIZE,
      );

    let expiredCount = 0;
    for (const paymentId of paymentIds) {
      try {
        const expired = await this.transactionRunner.execute(async (tx) => {
          const locked = await this.paymentRepository.findByIdForUpdate(
            paymentId,
            tx,
          );
          if (!locked || !locked.deadline.isExpired(now)) {
            return false;
          }

          if (
            locked.status !== PAYMENT_STATUS.PENDING &&
            locked.status !== PAYMENT_STATUS.PROCESSING
          ) {
            return false;
          }

          const activeAttempt = locked.findActiveOrUnknownAttempt();
          if (
            activeAttempt &&
            activeAttempt.status !== PAYMENT_ATTEMPT_STATUS.CREATED
          ) {
            return false;
          }

          const expectedVersion = locked.version;
          locked.expire(now);
          const events = locked.pullDomainEvents();
          await this.paymentRepository.update(locked, expectedVersion, tx);
          await this.outboxRepository.enqueue(events, tx);
          return true;
        }, EXPIRATION_TX_RETRY_OPTIONS);

        if (expired) {
          expiredCount += 1;
        }
      } catch (error) {
        this.logger.warn('Failed expiring payment', {
          event: 'payment.expiration_failed',
          paymentId,
          errorType: error instanceof Error ? error.name : 'UnknownError',
        });
      }
    }

    return expiredCount;
  }

  async pruneExpiredInitiationOperations(): Promise<number> {
    if (!this.initiationOperationRepository) {
      return 0;
    }
    const cutoff = new Date(this.clock.now().getTime() - 30 * 86_400_000);
    return this.initiationOperationRepository.pruneExpiredUnreferenced(
      cutoff,
      EXPIRATION_BATCH_SIZE,
    );
  }
}
