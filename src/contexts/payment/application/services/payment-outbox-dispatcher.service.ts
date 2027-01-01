import { randomUUID } from 'node:crypto';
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
  PAYMENT_OUTBOX_REPOSITORY_PORT,
  PAYMENT_OUTBOX_SINK_PORT,
  type ClaimedOutboxEvent,
  type PaymentOutboxDeliveryResult,
  type PaymentOutboxRepository,
  type PaymentOutboxSinkPort,
} from '../ports/payment-supporting.ports.js';

const OUTBOX_BATCH_SIZE = 50;
const OUTBOX_LEASE_DURATION_MS = 60_000;
const OUTBOX_MAX_ATTEMPTS = 8;

@Injectable()
export class LocalLogPaymentOutboxSink implements PaymentOutboxSinkPort {
  constructor(
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  deliver(event: ClaimedOutboxEvent): Promise<PaymentOutboxDeliveryResult> {
    this.logger.info(
      'Payment integration event acknowledged by local V1 outbox log sink (no external broker configured)',
      {
        event: 'payment.outbox_event_dispatched',
        sinkType: 'LOCAL_LOG_V1',
        outboxEventId: event.id,
        idempotencyKey: event.id,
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

    return Promise.resolve({
      kind: 'LOCAL_LOG_ACKNOWLEDGED',
      sinkType: 'LOCAL_LOG_V1',
    });
  }
}

@Injectable()
export class PaymentOutboxDispatcherService {
  private readonly workerId = `payment-outbox-${randomUUID()}`;
  private readonly effectiveSink: PaymentOutboxSinkPort;

  constructor(
    @Inject(PAYMENT_OUTBOX_REPOSITORY_PORT)
    private readonly outboxRepository: PaymentOutboxRepository,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
    @Optional()
    @Inject(PAYMENT_OUTBOX_SINK_PORT)
    sink?: PaymentOutboxSinkPort,
  ) {
    this.effectiveSink = sink ?? new LocalLogPaymentOutboxSink(this.logger);
  }

  async dispatchDueEvents(): Promise<number> {
    const now = this.clock.now();
    const claimed = await this.outboxRepository.claimDueBatch({
      workerId: this.workerId,
      leaseDurationMs: OUTBOX_LEASE_DURATION_MS,
      batchSize: OUTBOX_BATCH_SIZE,
      now,
    });

    let handledCount = 0;
    for (const event of claimed) {
      const eventNow = this.clock.now();
      try {
        const result = await this.effectiveSink.deliver(event);
        if (result.kind === 'LOCAL_LOG_ACKNOWLEDGED') {
          await this.outboxRepository.markLocalLogAcknowledged(
            event.id,
            this.workerId,
            result.sinkType,
            eventNow,
          );
          handledCount += 1;
          continue;
        }

        if (result.kind === 'PUBLISHED') {
          await this.outboxRepository.markPublished(
            event.id,
            this.workerId,
            eventNow,
            result.sinkType,
          );
          handledCount += 1;
          continue;
        }

        await this.recordDeliveryFailure(event, result.errorCode, eventNow);
      } catch (error) {
        const errorCode =
          error instanceof Error ? error.name : 'DISPATCH_ERROR';
        await this.recordDeliveryFailure(event, errorCode, eventNow);
      }
    }

    return handledCount;
  }

  private async recordDeliveryFailure(
    event: ClaimedOutboxEvent,
    errorCode: string,
    now: Date,
  ): Promise<void> {
    const backoffSeconds = Math.min(3600, 15 * 2 ** event.attempts);
    await this.outboxRepository.markFailed({
      id: event.id,
      workerId: this.workerId,
      errorCode,
      nextAttemptAt: new Date(now.getTime() + backoffSeconds * 1000),
      maxAttempts: OUTBOX_MAX_ATTEMPTS,
      now,
    });
    this.logger.warn('Payment outbox event delivery failed', {
      event: 'payment.outbox_event_delivery_failed',
      outboxEventId: event.id,
      idempotencyKey: event.id,
      eventType: event.eventType,
      attempts: event.attempts,
      maxAttempts: OUTBOX_MAX_ATTEMPTS,
      errorCode,
    });
  }
}
