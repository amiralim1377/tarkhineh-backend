import { Inject } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import {
  LOGGER_PORT,
  type LoggerPort,
} from '../../../../shared/application/ports/logger.port.js';
import { PricingCompensationRecoveryService } from '../../application/services/pricing-compensation-recovery.service.js';
import {
  PRICING_COMPENSATION_RECOVERY_JOB_NAME,
  PRICING_COMPENSATION_RECOVERY_QUEUE,
} from '../scheduling/pricing-compensation-recovery.constants.js';

@Processor(PRICING_COMPENSATION_RECOVERY_QUEUE)
export class PricingCompensationRecoveryProcessor extends WorkerHost {
  constructor(
    private readonly recoveryService: PricingCompensationRecoveryService,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name !== PRICING_COMPENSATION_RECOVERY_JOB_NAME) {
      throw new Error(
        `Unsupported pricing compensation recovery job: ${job.name}`,
      );
    }

    const resolvedCount =
      await this.recoveryService.processPendingCompensations();

    if (resolvedCount > 0) {
      this.logger.info('Pricing usage compensation recovery batch completed.', {
        event: 'pricing.compensation.batch_completed',
        context: 'pricing',
        jobId: job.id,
        resolvedCount,
      });
    }
  }
}
