import { Inject } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import {
  LOGGER_PORT,
  type LoggerPort,
} from '../../../../shared/application/ports/logger.port.js';
import { CartExpirationService } from '../../application/services/cart-expiration.service.js';
import {
  CART_EXPIRATION_JOB_NAME,
  CART_EXPIRATION_QUEUE,
} from '../scheduling/cart-expiration.constants.js';

@Processor(CART_EXPIRATION_QUEUE)
export class CartExpirationProcessor extends WorkerHost {
  constructor(
    private readonly cartExpirationService: CartExpirationService,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name !== CART_EXPIRATION_JOB_NAME) {
      throw new Error(`Unsupported cart expiration job: ${job.name}`);
    }

    this.logger.debug('Processing cart expiration job.', {
      jobId: job.id,
      jobName: job.name,
    });

    await this.cartExpirationService.expireInactiveCarts();

    this.logger.info('Cart expiration job completed.', {
      jobId: job.id,
      jobName: job.name,
    });
  }
}
