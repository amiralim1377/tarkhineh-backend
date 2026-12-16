import { Inject } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import {
  LOGGER_PORT,
  type LoggerPort,
} from '../../../../shared/application/ports/logger.port.js';
import { CartLifecycleService } from '../../application/services/cart-lifecycle.service.js';
import {
  CART_EXPIRATION_JOB_NAME,
  CART_EXPIRATION_QUEUE,
} from '../scheduling/cart-expiration.constants.js';

@Processor(CART_EXPIRATION_QUEUE)
export class CartLifecycleProcessor extends WorkerHost {
  constructor(
    private readonly cartLifecycleService: CartLifecycleService,

    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name !== CART_EXPIRATION_JOB_NAME) {
      throw new Error(`Unsupported cart lifecycle job: ${job.name}`);
    }

    this.logger.debug('Processing cart lifecycle job.', {
      jobId: job.id,
      jobName: job.name,
    });

    await this.cartLifecycleService.processLifecycleTransitions();

    this.logger.info('Cart lifecycle job completed.', {
      jobId: job.id,
      jobName: job.name,
    });
  }
}
