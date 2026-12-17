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
  PROMOTION_USAGE_EXPIRATION_BATCH_SIZE,
  PROMOTION_USAGE_EXPIRATION_MAX_BATCHES_PER_RUN,
} from '../../infrastructure/scheduling/promotion-usage-expiration.constants.js';
import {
  COUPON_USAGE_REPOSITORY_PORT,
  type CouponUsageRepository,
} from '../ports/coupon-usage.repository.port.js';

@Injectable()
export class PromotionUsageExpirationService {
  constructor(
    @Inject(COUPON_USAGE_REPOSITORY_PORT)
    private readonly usageRepository: CouponUsageRepository,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async processStaleReservations(params?: {
    readonly batchSize?: number;
    readonly maxBatches?: number;
  }): Promise<number> {
    const batchSize =
      params?.batchSize ?? PROMOTION_USAGE_EXPIRATION_BATCH_SIZE;
    const maxBatches =
      params?.maxBatches ?? PROMOTION_USAGE_EXPIRATION_MAX_BATCHES_PER_RUN;
    let totalExpired = 0;

    for (let batchIndex = 0; batchIndex < maxBatches; batchIndex += 1) {
      const now = this.clock.now();
      let expiredInBatch = 0;

      try {
        expiredInBatch = await this.usageRepository.expireStaleReservations(
          now,
          batchSize,
        );
      } catch (error) {
        this.logger.error(
          'Failed expiring a batch of stale promotion/coupon reservations.',
          {
            event: 'promotion.usage.expiration_batch_failed',
            context: 'promotion',
            batchIndex,
            batchSize,
            totalExpiredSoFar: totalExpired,
            errorType: error instanceof Error ? error.name : 'UnknownError',
            errorMessage: error instanceof Error ? error.message : String(error),
          },
        );
        throw error;
      }

      totalExpired += expiredInBatch;
      if (expiredInBatch === 0) {
        break;
      }
    }

    if (totalExpired > 0) {
      this.logger.info('Expired stale promotion/coupon reservations batch.', {
        event: 'promotion.usage.stale_expired',
        context: 'promotion',
        totalExpired,
        batchSize,
      });
    }

    return totalExpired;
  }
}
