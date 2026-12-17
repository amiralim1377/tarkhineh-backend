import { Inject } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import {
  LOGGER_PORT,
  type LoggerPort,
} from '../../../../shared/application/ports/logger.port.js';
import { PromotionUsageExpirationService } from '../../application/services/promotion-usage-expiration.service.js';
import {
  PROMOTION_USAGE_EXPIRATION_JOB_NAME,
  PROMOTION_USAGE_EXPIRATION_QUEUE,
} from '../scheduling/promotion-usage-expiration.constants.js';

@Processor(PROMOTION_USAGE_EXPIRATION_QUEUE)
export class PromotionUsageExpirationProcessor extends WorkerHost {
  constructor(
    private readonly expirationService: PromotionUsageExpirationService,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name !== PROMOTION_USAGE_EXPIRATION_JOB_NAME) {
      throw new Error(
        `Unsupported promotion usage expiration job: ${job.name}`,
      );
    }

    this.logger.debug('Processing promotion stale usage expiration job.', {
      event: 'promotion.usage.expiration_job_started',
      context: 'promotion',
      jobId: job.id,
      jobName: job.name,
    });

    const expiredCount =
      await this.expirationService.processStaleReservations();

    this.logger.debug('Promotion stale usage expiration job completed.', {
      event: 'promotion.usage.expiration_job_completed',
      context: 'promotion',
      jobId: job.id,
      jobName: job.name,
      expiredCount,
    });
  }
}
