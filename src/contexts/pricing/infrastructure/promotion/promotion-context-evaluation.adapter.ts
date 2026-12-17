import { Inject, Injectable } from '@nestjs/common';
import {
  PROMOTION_COUPON_USAGE_SERVICE,
  type PromotionCouponUsageService,
} from '../../../promotion/contracts/coupon-usage.contract.js';
import {
  PROMOTION_EVALUATION_SERVICE,
  type PromotionEvaluationService,
} from '../../../promotion/contracts/promotion-evaluation.contract.js';
import type {
  EvaluatePricingPromotionsInput,
  EvaluatePricingPromotionsResult,
  PricingPromotionEvaluationPort,
  ReleasePricingCouponsInput,
  ReservePricingCouponsInput,
} from '../../application/ports/pricing-promotion-evaluation.port.js';

@Injectable()
export class PromotionContextEvaluationAdapter
  implements PricingPromotionEvaluationPort
{
  constructor(
    @Inject(PROMOTION_EVALUATION_SERVICE)
    private readonly evaluationService: PromotionEvaluationService,
    @Inject(PROMOTION_COUPON_USAGE_SERVICE)
    private readonly couponUsageService: PromotionCouponUsageService,
  ) {}

  async evaluatePromotions(
    input: EvaluatePricingPromotionsInput,
  ): Promise<EvaluatePricingPromotionsResult> {
    const result = await this.evaluationService.evaluatePromotions({
      organizationId: input.organizationId,
      branchId: input.branchId,
      fulfillmentType: input.fulfillmentType,
      customerId: input.customerId,
      itemsSubtotalInToman: input.itemsSubtotalInToman,
      lines: input.lines,
      couponCodes: input.couponCodes,
      evaluatedAt: input.evaluatedAt,
    });

    return {
      evaluatedAt: result.evaluatedAt,
      instructions: result.instructions.map((instruction) => ({
        promotionId: instruction.promotionId,
        promotionName: instruction.promotionName,
        promotionVersion: instruction.promotionVersion,
        campaignId: instruction.campaignId,
        campaignName: instruction.campaignName,
        activationSource: instruction.activationChannel,
        couponId: instruction.couponId,
        couponCode: instruction.couponCode,
        targetType: instruction.targetType,
        eligibleBranchMenuItemIds: instruction.eligibleBranchMenuItemIds,
        effectType: instruction.effectType,
        percentageBps: instruction.percentageBps,
        fixedAmountInToman: instruction.fixedAmountInToman,
        applicationBasis: instruction.applicationBasis,
        maxDiscountAmountInToman: instruction.maxDiscountAmountInToman,
        priority: instruction.priority,
        stackingMode: instruction.stackingMode,
        exclusivityGroup: instruction.exclusivityGroup,
      })),
      couponOutcomes: result.couponOutcomes,
    };
  }

  async reserveCoupons(input: ReservePricingCouponsInput): Promise<void> {
    await this.couponUsageService.reserveCouponUsages({
      organizationId: input.organizationId,
      branchId: input.branchId,
      customerId: input.customerId,
      couponCodes: input.couponCodes,
      reservationKey: input.reservationKey,
      referenceType: input.referenceType,
      referenceId: input.referenceId,
      ttlSeconds: input.ttlSeconds,
      now: input.now,
    });
  }

  async releaseCoupons(input: ReleasePricingCouponsInput): Promise<void> {
    await this.couponUsageService.releaseCouponReservations({
      organizationId: input.organizationId,
      reservationKey: input.reservationKey,
      reason: input.reason,
      now: input.now,
    });
  }
}
