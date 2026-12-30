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
        // V1 local outbox sink: logs structured domain events durably and marks
        // them dispatched locally. No external message broker or remote bus is
        // integrated yet; strongly consistent cross-context Order updates occur
        // atomically inside the originating database transaction via contracts.
        this.logger.info(
          'Payment integration event acknowledged by local V1 outbox log sink',
          {
            event: 'payment.outbox_event_dispatched',
            sinkType: 'LOCAL_LOG_V1',
            outboxEventId: event.id,
            eventType: event.eventType,
            schemaVersion: event.schemaVersion,
            organizationId: event.organizationId,
            branchId: event.branchId,
            orderId: event.orderId,
            paymentId: event.paymentId,
            aggregateType: event.aggregateType,
            aggregateId: event.aggregateId,
          },
        );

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
