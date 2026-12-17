import type { DiscountEffectType } from '../domain/types/discount-effect-type.type.js';
import type { DiscountTargetType } from '../domain/types/discount-target-type.type.js';
import type { EligibilityRejectionReason } from '../domain/types/eligibility-rejection-reason.type.js';
import type { FixedDiscountApplicationBasis } from '../domain/types/fixed-discount-application-basis.type.js';
import type { PromotionFulfillmentType } from '../domain/types/fulfillment-channel.type.js';
import type { StackingMode } from '../domain/types/stacking-mode.type.js';

export const PROMOTION_EVALUATION_SERVICE = Symbol(
  'PROMOTION_EVALUATION_SERVICE',
);

export interface PromotionEvaluationLineInput {
  readonly branchMenuItemId: string;
  readonly menuItemId: string | null;
  readonly quantity: number;
  readonly isOrderable: boolean;
}

export interface EvaluatePromotionsContractInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly fulfillmentType: PromotionFulfillmentType;
  readonly customerId: string | null;
  readonly itemsSubtotalInToman: number;
  readonly lines: readonly PromotionEvaluationLineInput[];
  readonly couponCodes?: readonly string[];
  readonly evaluatedAt?: Date;
}

export interface PromotionDiscountInstruction {
  readonly promotionId: string;
  readonly promotionName: string;
  readonly promotionVersion: number;
  readonly campaignId: string | null;
  readonly campaignName: string | null;
  readonly activationChannel: 'AUTOMATIC' | 'COUPON';
  readonly couponId: string | null;
  readonly couponCode: string | null;
  readonly targetType: DiscountTargetType;
  readonly eligibleBranchMenuItemIds: readonly string[];
  readonly effectType: DiscountEffectType;
  readonly percentageBps: number | null;
  readonly fixedAmountInToman: number | null;
  readonly applicationBasis: FixedDiscountApplicationBasis | null;
  readonly maxDiscountAmountInToman: number | null;
  readonly priority: number;
  readonly stackingMode: StackingMode;
  readonly exclusivityGroup: string | null;
}

export interface CouponEvaluationOutcomeView {
  readonly submittedCode: string;
  readonly normalizedCode: string | null;
  readonly couponId: string | null;
  readonly promotionId: string | null;
  readonly isValid: boolean;
  readonly applied: boolean;
  readonly deduplicatedWithAutomatic: boolean;
  readonly rejectionReason: EligibilityRejectionReason | null;
}

export interface RejectedPromotionDiagnosticView {
  readonly promotionId: string;
  readonly promotionName: string;
  readonly activationChannel: 'AUTOMATIC' | 'COUPON';
  readonly couponCode: string | null;
  readonly reason: EligibilityRejectionReason;
}

export interface EvaluatePromotionsContractResult {
  readonly evaluatedAt: Date;
  readonly instructions: readonly PromotionDiscountInstruction[];
  readonly couponOutcomes: readonly CouponEvaluationOutcomeView[];
  readonly rejectedCandidates: readonly RejectedPromotionDiagnosticView[];
}

export interface PromotionEvaluationService {
  evaluatePromotions(
    input: EvaluatePromotionsContractInput,
  ): Promise<EvaluatePromotionsContractResult>;
}
