import {
  Inject,
  Injectable,
  type OnApplicationBootstrap,
} from '@nestjs/common';

import {
  LOGGER_PORT,
  type LoggerPort,
} from '../../../../shared/application/ports/logger.port.js';

import {
  RECURRING_JOB_SCHEDULER_PORT,
  type RecurringJobSchedulerPort,
} from '../../../../shared/application/ports/recurring-job-scheduler.port.js';

import {
  CART_EXPIRATION_INTERVAL_MS,
  CART_EXPIRATION_JOB_NAME,
  CART_EXPIRATION_QUEUE,
  CART_EXPIRATION_SCHEDULER_ID,
} from '../scheduling/cart-expiration.constants.js';

@Injectable()
export class CartExpirationScheduler implements OnApplicationBootstrap {
  constructor(
    @Inject(RECURRING_JOB_SCHEDULER_PORT)
    private readonly recurringJobScheduler: RecurringJobSchedulerPort,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.recurringJobScheduler.upsertRecurringJob({
      queueName: CART_EXPIRATION_QUEUE,
      schedulerId: CART_EXPIRATION_SCHEDULER_ID,
      jobName: CART_EXPIRATION_JOB_NAME,
      data: {},
      schedule: {
        type: 'INTERVAL',
        intervalMs: CART_EXPIRATION_INTERVAL_MS,
      },
      retry: {
        maxAttempts: 3,
        backoff: {
          strategy: 'exponential',
          delayMs: 5_000,
        },
      },
      retention: {
        removeOnComplete: 100,
        removeOnFail: 1_000,
      },
    });

    this.logger.info('Cart expiration recurring job registered successfully.');
  }
}
