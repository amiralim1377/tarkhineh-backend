import { Inject, Injectable } from '@nestjs/common';
import {
  PROMOTION_EVALUATION_SERVICE,
  type PromotionEvaluationService,
} from '../../../promotion/contracts/promotion-evaluation.contract.js';
import {
  PROMOTION_USAGE_SERVICE,
  type PromotionUsageService,
} from '../../../promotion/contracts/promotion-usage.contract.js';
import { sanitizePublicCouponRejectionReason } from '../../../promotion/domain/policies/public-coupon-rejection.policy.js';
import type {
  EvaluatePricingPromotionsInput,
  EvaluatePricingPromotionsResult,
  PricingPromotionEvaluationPort,
  ReleasePricingUsagesInput,
  ReservePricingUsagesInput,
} from '../../application/ports/pricing-promotion-evaluation.port.js';

@Injectable()
export class PromotionContextEvaluationAdapter
  implements PricingPromotionEvaluationPort
{
  constructor(
    @Inject(PROMOTION_EVALUATION_SERVICE)
    private readonly evaluationService: PromotionEvaluationService,
    @Inject(PROMOTION_USAGE_SERVICE)
    private readonly promotionUsageService: PromotionUsageService,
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

  async reserveUsages(input: ReservePricingUsagesInput): Promise<void> {
    await this.promotionUsageService.reservePromotionUsages({
      organizationId: input.organizationId,
      branchId: input.branchId,
      customerId: input.customerId,
      reservationKey: input.reservationKey,
      referenceType: input.referenceType,
      referenceId: input.referenceId,
      applications: input.applications,
      ttlSeconds: input.ttlSeconds,
      now: input.now,
    });
  }

  async releaseUsages(input: ReleasePricingUsagesInput): Promise<void> {
    await this.promotionUsageService.releaseReservations({
      organizationId: input.organizationId,
      reservationKey: input.reservationKey,
      customerId: input.customerId,
      reason: input.reason,
      now: input.now,
    });
  }

  sanitizePublicCouponRejectionReason(reason: string | null): string | null {
    return sanitizePublicCouponRejectionReason(reason);
  }
}
