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
  PRICING_COMPENSATION_BATCH_SIZE,
  PRICING_COMPENSATION_MAX_ATTEMPTS,
} from '../../infrastructure/scheduling/pricing-compensation-recovery.constants.js';
import {
  PRICING_PROMOTION_EVALUATION_PORT,
  type PricingPromotionEvaluationPort,
} from '../ports/pricing-promotion-evaluation.port.js';
import {
  PRICING_USAGE_COMPENSATION_REPOSITORY_PORT,
  type PricingUsageCompensationRepository,
} from '../ports/pricing-usage-compensation.repository.port.js';

@Injectable()
export class PricingCompensationRecoveryService {
  constructor(
    @Inject(PRICING_USAGE_COMPENSATION_REPOSITORY_PORT)
    private readonly compensationRepository: PricingUsageCompensationRepository,
    @Inject(PRICING_PROMOTION_EVALUATION_PORT)
    private readonly promotionPort: PricingPromotionEvaluationPort,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async processPendingCompensations(): Promise<number> {
    const now = this.clock.now();
    const dueRecords = await this.compensationRepository.findDuePending(
      now,
      PRICING_COMPENSATION_BATCH_SIZE,
    );

    let resolvedCount = 0;

    for (const record of dueRecords) {
      const attemptTime = this.clock.now();
      try {
        await this.promotionPort.releaseUsages({
          organizationId: record.organizationId,
          reservationKey: record.reservationKey,
          reason: record.reason,
          now: attemptTime,
        });

        await this.compensationRepository.markResolved(record.id, attemptTime);
        resolvedCount += 1;

        this.logger.info('Resolved pending promotion usage compensation.', {
          event: 'pricing.compensation.resolved',
          context: 'pricing',
          compensationId: record.id,
          quoteId: record.quoteId,
          reservationKey: record.reservationKey,
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : String(error);
        // Treat "reservation not found" or already released as safely resolved
        if (
          error instanceof Error &&
          'code' in error &&
          (error.code === 'PROMOTION.PROMOTION_RESERVATION_NOT_FOUND' ||
            error.code === 'PROMOTION.COUPON_RESERVATION_NOT_FOUND')
        ) {
          await this.compensationRepository.markResolved(record.id, attemptTime);
          resolvedCount += 1;
          continue;
        }

        const backoffSeconds = Math.min(3600, 30 * 2 ** record.attempts);
        const nextRetryAt = new Date(
          attemptTime.getTime() + backoffSeconds * 1000,
        );

        await this.compensationRepository.markAttemptFailed({
          id: record.id,
          errorMessage: message,
          nextRetryAt,
          exhaustAfterAttempts: PRICING_COMPENSATION_MAX_ATTEMPTS,
          now: attemptTime,
        });

        this.logger.error('Failed recovering promotion usage compensation.', {
          event: 'pricing.compensation.retry_failed',
          context: 'pricing',
          compensationId: record.id,
          quoteId: record.quoteId,
          reservationKey: record.reservationKey,
          attempts: record.attempts + 1,
          errorMessage: message,
        });
      }
    }

    return resolvedCount;
  }
}
