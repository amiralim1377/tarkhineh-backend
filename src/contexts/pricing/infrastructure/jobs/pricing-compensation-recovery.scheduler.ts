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
  PRICING_COMPENSATION_RECOVERY_JOB_NAME,
  PRICING_COMPENSATION_RECOVERY_QUEUE,
  PRICING_COMPENSATION_RECOVERY_SCHEDULER_ID,
} from '../scheduling/pricing-compensation-recovery.constants.js';

@Injectable()
export class PricingCompensationRecoveryScheduler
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
      'PRICING_COMPENSATION_RETRY_INTERVAL_MS',
    );

    await this.recurringJobScheduler.upsertRecurringJob({
      queueName: PRICING_COMPENSATION_RECOVERY_QUEUE,
      schedulerId: PRICING_COMPENSATION_RECOVERY_SCHEDULER_ID,
      jobName: PRICING_COMPENSATION_RECOVERY_JOB_NAME,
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
      'Pricing usage compensation recovery recurring job registered successfully.',
      {
        event: 'pricing.compensation.scheduler_registered',
        context: 'pricing',
        queueName: PRICING_COMPENSATION_RECOVERY_QUEUE,
        intervalMs,
      },
    );
  }
}
