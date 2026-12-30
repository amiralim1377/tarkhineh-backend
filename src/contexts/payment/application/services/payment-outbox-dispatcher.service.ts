import { randomUUID } from 'node:crypto';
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
  PAYMENT_OUTBOX_REPOSITORY_PORT,
  type PaymentOutboxRepository,
} from '../ports/payment-supporting.ports.js';

const OUTBOX_BATCH_SIZE = 50;
const OUTBOX_LEASE_DURATION_MS = 60_000;
const OUTBOX_MAX_ATTEMPTS = 8;

@Injectable()
export class PaymentOutboxDispatcherService {
  private readonly workerId = `payment-outbox-${randomUUID()}`;

  constructor(
    @Inject(PAYMENT_OUTBOX_REPOSITORY_PORT)
    private readonly outboxRepository: PaymentOutboxRepository,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async dispatchDueEvents(): Promise<number> {
    const now = this.clock.now();
    const claimed = await this.outboxRepository.claimDueBatch({
      workerId: this.workerId,
      leaseDurationMs: OUTBOX_LEASE_DURATION_MS,
      batchSize: OUTBOX_BATCH_SIZE,
      now,
    });

    let publishedCount = 0;
    for (const event of claimed) {
      const eventNow = this.clock.now();
      try {
        // Durable outbox publication hook (structured log + future broker/subscriber sink).
        // Strongly consistent Order.paymentStatus updates already occurred atomically
        // via ORDER_PAYMENT_CONTRACT in the originating transaction.
        this.logger.info('Payment integration event dispatched', {
          event: 'payment.outbox_event_dispatched',
          outboxEventId: event.id,
          eventType: event.eventType,
          schemaVersion: event.schemaVersion,
          organizationId: event.organizationId,
          branchId: event.branchId,
          orderId: event.orderId,
          paymentId: event.paymentId,
          aggregateType: event.aggregateType,
          aggregateId: event.aggregateId,
        });

        await this.outboxRepository.markPublished(
          event.id,
          this.workerId,
          eventNow,
        );
        publishedCount += 1;
      } catch (error) {
        const backoffSeconds = Math.min(3600, 15 * 2 ** event.attempts);
        await this.outboxRepository.markFailed({
          id: event.id,
          workerId: this.workerId,
          errorCode: error instanceof Error ? error.name : 'DISPATCH_ERROR',
          nextAttemptAt: new Date(eventNow.getTime() + backoffSeconds * 1000),
          maxAttempts: OUTBOX_MAX_ATTEMPTS,
          now: eventNow,
        });
      }
    }

    return publishedCount;
  }
}
