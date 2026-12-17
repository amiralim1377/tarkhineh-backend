import type { Campaign } from '../entities/campaign.entity.js';
import type { Coupon } from '../entities/coupon.entity.js';
import type { Promotion } from '../entities/promotion.entity.js';
import { CAMPAIGN_STATUS } from '../types/campaign-status.type.js';
import { DISCOUNT_TARGET_TYPE } from '../types/discount-target-type.type.js';
import {
  ELIGIBILITY_REJECTION_REASON,
  type EligibilityRejectionReason,
} from '../types/eligibility-rejection-reason.type.js';
import type { PromotionFulfillmentType } from '../types/fulfillment-channel.type.js';
import { SCHEDULE_STATUS } from '../types/schedule-status.type.js';
import { CouponCode } from '../value-objects/coupon-code.vo.js';
import { CouponValidationDomainService } from './coupon-validation.domain-service.js';

export interface EvaluablePurchaseLine {
  readonly branchMenuItemId: string;
  readonly menuItemId: string | null;
  readonly quantity: number;
  readonly isOrderable: boolean;
  readonly branchMenuCategoryIds: readonly string[];
  readonly menuCategoryIds: readonly string[];
}

export interface SubmittedCouponCandidate {
  readonly submittedCode: string;
  readonly normalizedCode: string | null;
  readonly coupon: Coupon | null;
  readonly promotion: Promotion | null;
  readonly activeTotalCouponUsageCount?: number;
  readonly customerCouponUsageCount: number;
  readonly customerPromotionUsageCount: number;
}

export interface EvaluatePromotionEligibilityInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly fulfillmentType: PromotionFulfillmentType;
  readonly customerId: string | null;
  readonly itemsSubtotalInToman: number;
  readonly lines: readonly EvaluablePurchaseLine[];
  readonly automaticPromotions: readonly Promotion[];
  readonly submittedCoupons: readonly SubmittedCouponCandidate[];
  readonly campaignsById: ReadonlyMap<string, Campaign>;
  readonly activeTotalPromotionUsageCounts?: ReadonlyMap<string, number>;
  readonly customerPromotionUsageCounts: ReadonlyMap<string, number>;
  readonly now: Date;
}

export interface EligiblePromotionCandidate {
  readonly promotion: Promotion;
  readonly campaign: Campaign | null;
  readonly activationChannel: 'AUTOMATIC' | 'COUPON';
  readonly coupon: Coupon | null;
  readonly eligibleBranchMenuItemIds: readonly string[];
}

export interface RejectedPromotionCandidate {
  readonly promotionId: string;
  readonly promotionName: string;
  readonly activationChannel: 'AUTOMATIC' | 'COUPON';
  readonly couponCode: string | null;
  readonly reason: EligibilityRejectionReason;
}

export interface CouponEvaluationOutcome {
  readonly submittedCode: string;
  readonly normalizedCode: string | null;
  readonly couponId: string | null;
  readonly promotionId: string | null;
  readonly isValid: boolean;
  readonly applied: boolean;
  readonly deduplicatedWithAutomatic: boolean;
  readonly rejectionReason: EligibilityRejectionReason | null;
}

export interface PromotionEligibilityEvaluationResult {
  readonly eligibleCandidates: readonly EligiblePromotionCandidate[];
  readonly rejectedCandidates: readonly RejectedPromotionCandidate[];
  readonly couponOutcomes: readonly CouponEvaluationOutcome[];
}

export class PromotionEligibilityDomainService {
  private readonly couponValidation = new CouponValidationDomainService();

  evaluate(
    input: EvaluatePromotionEligibilityInput,
  ): PromotionEligibilityEvaluationResult {
    const eligibleByPromotionId = new Map<string, EligiblePromotionCandidate>();
    const rejectedCandidates: RejectedPromotionCandidate[] = [];
    const couponOutcomes: CouponEvaluationOutcome[] = [];

    // 1. Evaluate Automatic promotions
    for (const promotion of input.automaticPromotions) {
      if (!promotion.supportsAutomatic()) {
        continue;
      }

      const campaign = promotion.campaignId
        ? (input.campaignsById.get(promotion.campaignId) ?? null)
        : null;
      const customerPromoUsage =
        input.customerPromotionUsageCounts.get(promotion.id) ?? 0;

      const outcome = this.evaluatePromotion({
        promotion,
        campaign,
        customerPromotionUsageCount: customerPromoUsage,
        input,
      });

      if (outcome.eligible) {
        if (!eligibleByPromotionId.has(promotion.id)) {
          eligibleByPromotionId.set(promotion.id, {
            promotion,
            campaign,
            activationChannel: 'AUTOMATIC',
            coupon: null,
            eligibleBranchMenuItemIds: outcome.eligibleBranchMenuItemIds,
          });
        }
      } else {
        rejectedCandidates.push({
          promotionId: promotion.id,
          promotionName: promotion.name,
          activationChannel: 'AUTOMATIC',
          couponCode: null,
          reason: outcome.reason,
        });
      }
    }

    // 2. Evaluate Submitted Coupons
    const seenNormalizedCodes = new Set<string>();

    for (const submitted of input.submittedCoupons) {
      let normalizedCode = submitted.normalizedCode;
      if (normalizedCode === null) {
        try {
          normalizedCode = CouponCode.create(submitted.submittedCode).value;
        } catch {
          couponOutcomes.push({
            submittedCode: submitted.submittedCode,
            normalizedCode: null,
            couponId: null,
            promotionId: null,
            isValid: false,
            applied: false,
            deduplicatedWithAutomatic: false,
            rejectionReason: ELIGIBILITY_REJECTION_REASON.COUPON_NOT_FOUND,
          });
          continue;
        }
      }

      if (seenNormalizedCodes.has(normalizedCode)) {
        couponOutcomes.push({
          submittedCode: submitted.submittedCode,
          normalizedCode,
          couponId: submitted.coupon?.id ?? null,
          promotionId: submitted.promotion?.id ?? null,
          isValid: false,
          applied: false,
          deduplicatedWithAutomatic: false,
          rejectionReason:
            ELIGIBILITY_REJECTION_REASON.DUPLICATE_COUPON_FOR_PROMOTION,
        });
        continue;
      }
      seenNormalizedCodes.add(normalizedCode);

      const coupon = submitted.coupon;
      const promotion = submitted.promotion;

      if (!coupon || !promotion || !promotion.supportsCoupon()) {
        couponOutcomes.push({
          submittedCode: submitted.submittedCode,
          normalizedCode,
          couponId: coupon?.id ?? null,
          promotionId: promotion?.id ?? null,
          isValid: false,
          applied: false,
          deduplicatedWithAutomatic: false,
          rejectionReason: ELIGIBILITY_REJECTION_REASON.COUPON_NOT_FOUND,
        });
        continue;
      }

      const couponValidationResult = this.couponValidation.validate({
        coupon,
        organizationId: input.organizationId,
        branchId: input.branchId,
        customerId: input.customerId,
        activeTotalUsageCount: submitted.activeTotalCouponUsageCount,
        customerUsageCount: submitted.customerCouponUsageCount,
        now: input.now,
      });

      if (!couponValidationResult.isValid) {
        rejectedCandidates.push({
          promotionId: promotion.id,
          promotionName: promotion.name,
          activationChannel: 'COUPON',
          couponCode: coupon.code.value,
          reason: couponValidationResult.reason,
        });
        couponOutcomes.push({
          submittedCode: submitted.submittedCode,
          normalizedCode,
          couponId: coupon.id,
          promotionId: promotion.id,
          isValid: false,
          applied: false,
          deduplicatedWithAutomatic: false,
          rejectionReason: couponValidationResult.reason,
        });
        continue;
      }

      const campaign = promotion.campaignId
        ? (input.campaignsById.get(promotion.campaignId) ?? null)
        : null;

      const promoOutcome = this.evaluatePromotion({
        promotion,
        campaign,
        customerPromotionUsageCount: submitted.customerPromotionUsageCount,
        input,
      });

      if (!promoOutcome.eligible) {
        rejectedCandidates.push({
          promotionId: promotion.id,
          promotionName: promotion.name,
          activationChannel: 'COUPON',
          couponCode: coupon.code.value,
          reason: promoOutcome.reason,
        });
        couponOutcomes.push({
          submittedCode: submitted.submittedCode,
          normalizedCode,
          couponId: coupon.id,
          promotionId: promotion.id,
          isValid: false,
          applied: false,
          deduplicatedWithAutomatic: false,
          rejectionReason: promoOutcome.reason,
        });
        continue;
      }

      const existing = eligibleByPromotionId.get(promotion.id);
      if (existing) {
        if (existing.activationChannel === 'AUTOMATIC') {
          // Promotion already qualified automatically; deduplicate without burning coupon quota
          couponOutcomes.push({
            submittedCode: submitted.submittedCode,
            normalizedCode,
            couponId: coupon.id,
            promotionId: promotion.id,
            isValid: true,
            applied: false,
            deduplicatedWithAutomatic: true,
            rejectionReason: null,
          });
        } else {
          // Another coupon already activated this exact Promotion
          rejectedCandidates.push({
            promotionId: promotion.id,
            promotionName: promotion.name,
            activationChannel: 'COUPON',
            couponCode: coupon.code.value,
            reason: ELIGIBILITY_REJECTION_REASON.DUPLICATE_COUPON_FOR_PROMOTION,
          });
          couponOutcomes.push({
            submittedCode: submitted.submittedCode,
            normalizedCode,
            couponId: coupon.id,
            promotionId: promotion.id,
            isValid: false,
            applied: false,
            deduplicatedWithAutomatic: false,
            rejectionReason:
              ELIGIBILITY_REJECTION_REASON.DUPLICATE_COUPON_FOR_PROMOTION,
          });
        }
        continue;
      }

      eligibleByPromotionId.set(promotion.id, {
        promotion,
        campaign,
        activationChannel: 'COUPON',
        coupon,
        eligibleBranchMenuItemIds: promoOutcome.eligibleBranchMenuItemIds,
      });

      couponOutcomes.push({
        submittedCode: submitted.submittedCode,
        normalizedCode,
        couponId: coupon.id,
        promotionId: promotion.id,
        isValid: true,
        applied: true,
        deduplicatedWithAutomatic: false,
        rejectionReason: null,
      });
    }

    return {
      eligibleCandidates: Object.freeze([...eligibleByPromotionId.values()]),
      rejectedCandidates: Object.freeze(rejectedCandidates),
      couponOutcomes: Object.freeze(couponOutcomes),
    };
  }

  private evaluatePromotion(params: {
    readonly promotion: Promotion;
    readonly campaign: Campaign | null;
    readonly customerPromotionUsageCount: number;
    readonly input: EvaluatePromotionEligibilityInput;
  }):
    | {
        readonly eligible: true;
        readonly eligibleBranchMenuItemIds: readonly string[];
      }
    | {
        readonly eligible: false;
        readonly reason: EligibilityRejectionReason;
      } {
    const { promotion, campaign, customerPromotionUsageCount, input } = params;

    if (promotion.organizationId !== input.organizationId) {
      return {
        eligible: false,
        reason: ELIGIBILITY_REJECTION_REASON.PROMOTION_BRANCH_MISMATCH,
      };
    }

    if (!promotion.isEnabled()) {
      return {
        eligible: false,
        reason: ELIGIBILITY_REJECTION_REASON.PROMOTION_NOT_ENABLED,
      };
    }

    const promoScheduleStatus = promotion.deriveScheduleStatusAt(input.now);
    if (promoScheduleStatus === SCHEDULE_STATUS.NOT_STARTED) {
      return {
        eligible: false,
        reason: ELIGIBILITY_REJECTION_REASON.PROMOTION_NOT_YET_STARTED,
      };
    }
    if (promoScheduleStatus === SCHEDULE_STATUS.EXPIRED) {
      return {
        eligible: false,
        reason: ELIGIBILITY_REJECTION_REASON.PROMOTION_EXPIRED,
      };
    }

    if (!promotion.coversBranch(input.branchId)) {
      return {
        eligible: false,
        reason: ELIGIBILITY_REJECTION_REASON.PROMOTION_BRANCH_MISMATCH,
      };
    }

    if (promotion.campaignId !== null) {
      if (
        !campaign ||
        campaign.organizationId !== input.organizationId ||
        campaign.status !== CAMPAIGN_STATUS.ENABLED
      ) {
        return {
          eligible: false,
          reason: ELIGIBILITY_REJECTION_REASON.CAMPAIGN_NOT_ENABLED,
        };
      }

      const campaignScheduleStatus = campaign.deriveScheduleStatusAt(input.now);
      if (campaignScheduleStatus === SCHEDULE_STATUS.NOT_STARTED) {
        return {
          eligible: false,
          reason: ELIGIBILITY_REJECTION_REASON.CAMPAIGN_NOT_YET_STARTED,
        };
      }
      if (campaignScheduleStatus === SCHEDULE_STATUS.EXPIRED) {
        return {
          eligible: false,
          reason: ELIGIBILITY_REJECTION_REASON.CAMPAIGN_EXPIRED,
        };
      }

      if (!campaign.coversBranch(input.branchId)) {
        return {
          eligible: false,
          reason: ELIGIBILITY_REJECTION_REASON.CAMPAIGN_BRANCH_MISMATCH,
        };
      }
    }

    const activeTotalPromotionUsageCount =
      input.activeTotalPromotionUsageCounts?.get(promotion.id);
    if (!promotion.hasAvailableTotalCapacity(activeTotalPromotionUsageCount)) {
      return {
        eligible: false,
        reason: ELIGIBILITY_REJECTION_REASON.PROMOTION_USAGE_LIMIT_REACHED,
      };
    }

    if (promotion.maxApplicationsPerCustomer !== null) {
      if (!input.customerId) {
        return {
          eligible: false,
          reason: ELIGIBILITY_REJECTION_REASON.CUSTOMER_AUTHENTICATION_REQUIRED,
        };
      }

      if (
        customerPromotionUsageCount >= promotion.maxApplicationsPerCustomer
      ) {
        return {
          eligible: false,
          reason: ELIGIBILITY_REJECTION_REASON.PROMOTION_CUSTOMER_LIMIT_REACHED,
        };
      }
    }

    if (!promotion.eligibility.supportsFulfillmentType(input.fulfillmentType)) {
      return {
        eligible: false,
        reason: ELIGIBILITY_REJECTION_REASON.FULFILLMENT_TYPE_NOT_ELIGIBLE,
      };
    }

    if (
      !promotion.eligibility.satisfiesMinSubtotal(input.itemsSubtotalInToman)
    ) {
      return {
        eligible: false,
        reason: ELIGIBILITY_REJECTION_REASON.MINIMUM_SUBTOTAL_NOT_MET,
      };
    }

    const matchingOrderableLines = this.matchTargetLines(
      promotion,
      input.lines,
    );

    if (matchingOrderableLines.length === 0) {
      return {
        eligible: false,
        reason: ELIGIBILITY_REJECTION_REASON.NO_ELIGIBLE_ITEMS,
      };
    }

    const eligibleQuantity = matchingOrderableLines.reduce(
      (sum, line) => sum + line.quantity,
      0,
    );

    if (
      !promotion.eligibility.satisfiesMinEligibleQuantity(eligibleQuantity)
    ) {
      return {
        eligible: false,
        reason: ELIGIBILITY_REJECTION_REASON.MINIMUM_QUANTITY_NOT_MET,
      };
    }

    return {
      eligible: true,
      eligibleBranchMenuItemIds: Object.freeze(
        matchingOrderableLines.map((line) => line.branchMenuItemId),
      ),
    };
  }

  private matchTargetLines(
    promotion: Promotion,
    lines: readonly EvaluablePurchaseLine[],
  ): readonly EvaluablePurchaseLine[] {
    const orderableLines = lines.filter((line) => line.isOrderable);

    switch (promotion.target.targetType) {
      case DISCOUNT_TARGET_TYPE.ORDER:
        return orderableLines;

      case DISCOUNT_TARGET_TYPE.PRODUCT: {
        const branchMenuItemIds = new Set(
          promotion.target.getBranchMenuItemIds(),
        );
        const menuItemIds = new Set(promotion.target.getMenuItemIds());

        return orderableLines.filter(
          (line) =>
            branchMenuItemIds.has(line.branchMenuItemId) ||
            (line.menuItemId !== null && menuItemIds.has(line.menuItemId)),
        );
      }

      case DISCOUNT_TARGET_TYPE.CATEGORY: {
        const branchMenuCategoryIds = new Set(
          promotion.target.getBranchMenuCategoryIds(),
        );
        const menuCategoryIds = new Set(promotion.target.getMenuCategoryIds());

        return orderableLines.filter(
          (line) =>
            line.branchMenuCategoryIds.some((id) =>
              branchMenuCategoryIds.has(id),
            ) ||
            line.menuCategoryIds.some((id) => menuCategoryIds.has(id)),
        );
      }
    }
  }
}
