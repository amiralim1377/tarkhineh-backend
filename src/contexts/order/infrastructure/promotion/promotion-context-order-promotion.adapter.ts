import { Inject, Injectable } from '@nestjs/common';

import { CouponReservationConflictError } from '../../../promotion/application/errors/coupon-reservation-conflict.error.js';
import { CouponReservationNotFoundError } from '../../../promotion/application/errors/coupon-reservation-not-found.error.js';
import { PromotionReservationConflictError } from '../../../promotion/application/errors/promotion-reservation-conflict.error.js';
import { PromotionReservationNotFoundError } from '../../../promotion/application/errors/promotion-reservation-not-found.error.js';
import {
  PROMOTION_USAGE_SERVICE,
  type PromotionUsageService,
} from '../../../promotion/contracts/promotion-usage.contract.js';
import {
  OrderPromotionReservationConflictPortError,
  OrderPromotionReservationNotFoundPortError,
  type ConfirmOrderPromotionRedemptionsInput,
  type OrderPromotionPort,
  type ReleaseOrderPromotionReservationsInput,
} from '../../application/ports/order-promotion.port.js';

@Injectable()
export class PromotionContextOrderPromotionAdapter
  implements OrderPromotionPort
{
  constructor(
    @Inject(PROMOTION_USAGE_SERVICE)
    private readonly promotionUsageService: PromotionUsageService,
  ) {}

  async confirmRedemptions(
    input: ConfirmOrderPromotionRedemptionsInput,
  ): Promise<void> {
    try {
      await this.promotionUsageService.confirmRedemptions({
        organizationId: input.organizationId,
        reservationKey: input.reservationKey,
        customerId: input.customerId,
        referenceId: input.referenceId,
        discountAmountsByPromotionId: input.discountAmountsByPromotionId,
        discountAmountsByCouponId: input.discountAmountsByCouponId,
        now: input.now,
      });
    } catch (error) {
      throw this.mapPromotionError(input.reservationKey, error);
    }
  }

  async releaseReservations(
    input: ReleaseOrderPromotionReservationsInput,
  ): Promise<void> {
    try {
      await this.promotionUsageService.releaseReservations({
        organizationId: input.organizationId,
        reservationKey: input.reservationKey,
        customerId: input.customerId,
        reason: input.reason,
        now: input.now,
      });
    } catch (error) {
      throw this.mapPromotionError(input.reservationKey, error);
    }
  }

  private mapPromotionError(reservationKey: string, error: unknown): unknown {
    if (
      error instanceof PromotionReservationConflictError ||
      error instanceof CouponReservationConflictError
    ) {
      return new OrderPromotionReservationConflictPortError(
        reservationKey,
        error.message,
      );
    }

    if (
      error instanceof PromotionReservationNotFoundError ||
      error instanceof CouponReservationNotFoundError
    ) {
      return new OrderPromotionReservationNotFoundPortError(reservationKey);
    }

    return error;
  }
}
