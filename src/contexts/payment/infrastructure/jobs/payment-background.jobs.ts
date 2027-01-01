import {
  Inject,
  Injectable,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';

import {
  LOGGER_PORT,
  type LoggerPort,
} from '../../../../shared/application/ports/logger.port.js';
import {
  RECURRING_JOB_SCHEDULER_PORT,
  type RecurringJobSchedulerPort,
} from '../../../../shared/application/ports/recurring-job-scheduler.port.js';
import {
  PAYMENT_CONFIG_PORT,
  type PaymentConfigPort,
} from '../../application/ports/payment-supporting.ports.js';
import { PaymentExpirationService } from '../../application/services/payment-expiration.service.js';
import { PaymentOutboxDispatcherService } from '../../application/services/payment-outbox-dispatcher.service.js';
import { PaymentReconciliationService } from '../../application/services/payment-reconciliation.service.js';

export const PAYMENT_RECONCILIATION_QUEUE = 'payment-reconciliation';
export const PAYMENT_RECONCILIATION_SCHEDULER_ID =
  'payment-reconciliation-scheduler';
export const PAYMENT_RECONCILIATION_JOB_NAME = 'reconcile-unknown-payments';

export const PAYMENT_EXPIRATION_QUEUE = 'payment-expiration';
export const PAYMENT_EXPIRATION_SCHEDULER_ID = 'payment-expiration-scheduler';
export const PAYMENT_EXPIRATION_JOB_NAME = 'expire-due-payments';

export const PAYMENT_OUTBOX_QUEUE = 'payment-outbox';
export const PAYMENT_OUTBOX_SCHEDULER_ID = 'payment-outbox-scheduler';
export const PAYMENT_OUTBOX_JOB_NAME = 'dispatch-payment-outbox';

@Injectable()
export class PaymentJobsScheduler implements OnApplicationBootstrap {
  constructor(
    @Inject(RECURRING_JOB_SCHEDULER_PORT)
    private readonly scheduler: RecurringJobSchedulerPort,
    @Inject(PAYMENT_CONFIG_PORT)
    private readonly configPort: PaymentConfigPort,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const config = this.configPort.getConfig();

    await Promise.all([
      this.scheduler.upsertRecurringJob({
        queueName: PAYMENT_RECONCILIATION_QUEUE,
        schedulerId: PAYMENT_RECONCILIATION_SCHEDULER_ID,
        jobName: PAYMENT_RECONCILIATION_JOB_NAME,
        data: {},
        schedule: { type: 'INTERVAL', intervalMs: config.reconciliationIntervalMs },
        retry: {
          maxAttempts: 3,
          backoff: { strategy: 'exponential', delayMs: 5_000 },
        },
        retention: { removeOnComplete: 100, removeOnFail: 1_000 },
      }),
      this.scheduler.upsertRecurringJob({
        queueName: PAYMENT_EXPIRATION_QUEUE,
        schedulerId: PAYMENT_EXPIRATION_SCHEDULER_ID,
        jobName: PAYMENT_EXPIRATION_JOB_NAME,
        data: {},
        schedule: { type: 'INTERVAL', intervalMs: config.expirationIntervalMs },
        retry: {
          maxAttempts: 3,
          backoff: { strategy: 'exponential', delayMs: 5_000 },
        },
        retention: { removeOnComplete: 100, removeOnFail: 1_000 },
      }),
      this.scheduler.upsertRecurringJob({
        queueName: PAYMENT_OUTBOX_QUEUE,
        schedulerId: PAYMENT_OUTBOX_SCHEDULER_ID,
        jobName: PAYMENT_OUTBOX_JOB_NAME,
        data: {},
        schedule: { type: 'INTERVAL', intervalMs: config.outboxDispatchIntervalMs },
        retry: {
          maxAttempts: 3,
          backoff: { strategy: 'exponential', delayMs: 5_000 },
        },
        retention: { removeOnComplete: 100, removeOnFail: 1_000 },
      }),
    ]);

    this.logger.info('Payment recurring background jobs registered', {
      event: 'payment.jobs_registered',
      context: 'payment',
      reconciliationIntervalMs: config.reconciliationIntervalMs,
      expirationIntervalMs: config.expirationIntervalMs,
      outboxDispatchIntervalMs: config.outboxDispatchIntervalMs,
    });
  }
}

@Processor(PAYMENT_RECONCILIATION_QUEUE)
export class PaymentReconciliationProcessor extends WorkerHost {
  constructor(
    private readonly reconciliationService: PaymentReconciliationService,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name !== PAYMENT_RECONCILIATION_JOB_NAME) {
      throw new Error(`Unsupported payment reconciliation job: ${job.name}`);
    }
    const result = await this.reconciliationService.runReconciliationBatch();
    if (
      result.appliedRecoveries > 0 ||
      result.escalatedInitiations > 0 ||
      result.escalatedAttempts > 0 ||
      result.reconciledAttempts > 0 ||
      result.escalatedRefunds > 0 ||
      result.reconciledRefunds > 0
    ) {
      this.logger.info('Payment reconciliation batch completed', {
        event: 'payment.reconciliation_batch_completed',
        jobId: job.id,
        ...result,
      });
    }
  }
}

@Processor(PAYMENT_EXPIRATION_QUEUE)
export class PaymentExpirationProcessor extends WorkerHost {
  constructor(
    private readonly expirationService: PaymentExpirationService,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name !== PAYMENT_EXPIRATION_JOB_NAME) {
      throw new Error(`Unsupported payment expiration job: ${job.name}`);
    }
    const expiredCount = await this.expirationService.expireDuePayments();
    const prunedInitiations =
      await this.expirationService.pruneExpiredInitiationOperations();
    if (expiredCount > 0 || prunedInitiations > 0) {
      this.logger.info('Payment expiration batch completed', {
        event: 'payment.expiration_batch_completed',
        jobId: job.id,
        expiredCount,
        prunedInitiations,
      });
    }
  }
}

@Processor(PAYMENT_OUTBOX_QUEUE)
export class PaymentOutboxProcessor extends WorkerHost {
  constructor(
    private readonly outboxDispatcher: PaymentOutboxDispatcherService,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name !== PAYMENT_OUTBOX_JOB_NAME) {
      throw new Error(`Unsupported payment outbox job: ${job.name}`);
    }
    const dispatchedCount = await this.outboxDispatcher.dispatchDueEvents();
    if (dispatchedCount > 0) {
      this.logger.debug('Payment outbox batch dispatched', {
        event: 'payment.outbox_batch_dispatched',
        jobId: job.id,
        dispatchedCount,
      });
    }
  }
}
