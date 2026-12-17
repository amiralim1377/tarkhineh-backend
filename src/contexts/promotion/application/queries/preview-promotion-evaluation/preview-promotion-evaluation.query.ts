import type {
  CouponEvaluationOutcomeView,
  PromotionDiscountInstruction,
} from '../../../contracts/promotion-evaluation.contract.js';
import type { PromotionFulfillmentType } from '../../../domain/types/fulfillment-channel.type.js';

export interface PreviewPromotionEvaluationItemInput {
  readonly branchMenuItemId: string;
  readonly quantity: number;
}

export interface PreviewPromotionEvaluationQueryInput {
  readonly branchId: string;
  readonly customerId: string | null;
  readonly fulfillmentType?: PromotionFulfillmentType | null;
  readonly couponCodes?: readonly string[];
  readonly items: readonly PreviewPromotionEvaluationItemInput[];
}

export interface PreviewPromotionEvaluationResult {
  readonly evaluatedAt: Date;
  readonly organizationId: string;
  readonly branchId: string;
  readonly eligibleDiscounts: readonly PromotionDiscountInstruction[];
  readonly couponOutcomes: readonly CouponEvaluationOutcomeView[];
}

export class PreviewPromotionEvaluationQuery {
  constructor(readonly input: PreviewPromotionEvaluationQueryInput) {}
}
