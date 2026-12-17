import {
  Inject,
  Injectable,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  LOGGER_PORT,
  type LoggerPort,
} from '../../../../shared/application/ports/logger.port.js';
import {
  RECURRING_JOB_SCHEDULER_PORT,
  type RecurringJobSchedulerPort,
} from '../../../../shared/application/ports/recurring-job-scheduler.port.js';
import {
  PROMOTION_USAGE_EXPIRATION_JOB_NAME,
  PROMOTION_USAGE_EXPIRATION_QUEUE,
  PROMOTION_USAGE_EXPIRATION_SCHEDULER_ID,
} from '../scheduling/promotion-usage-expiration.constants.js';

@Injectable()
export class PromotionUsageExpirationScheduler
  implements OnApplicationBootstrap
{
  constructor(
    @Inject(RECURRING_JOB_SCHEDULER_PORT)
    private readonly recurringJobScheduler: RecurringJobSchedulerPort,
    private readonly configService: ConfigService,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const intervalMs = this.configService.getOrThrow<number>(
      'PROMOTION_USAGE_EXPIRATION_INTERVAL_MS',
    );

    await this.recurringJobScheduler.upsertRecurringJob({
      queueName: PROMOTION_USAGE_EXPIRATION_QUEUE,
      schedulerId: PROMOTION_USAGE_EXPIRATION_SCHEDULER_ID,
      jobName: PROMOTION_USAGE_EXPIRATION_JOB_NAME,
      data: {},
      schedule: {
        type: 'INTERVAL',
        intervalMs,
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

    this.logger.info(
      'Promotion stale usage expiration recurring job registered successfully.',
      {
        event: 'promotion.usage.expiration_scheduler_registered',
        context: 'promotion',
        queueName: PROMOTION_USAGE_EXPIRATION_QUEUE,
        intervalMs,
      },
    );
  }
}
