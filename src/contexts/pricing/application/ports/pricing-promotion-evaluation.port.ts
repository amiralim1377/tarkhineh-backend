import type { PricingDiscountInstructionInput } from '../../domain/services/pricing-calculation.domain-service.js';
import type { FulfillmentType } from '../../domain/types/fulfillment-type.type.js';

export const PRICING_PROMOTION_EVALUATION_PORT = Symbol(
  'PRICING_PROMOTION_EVALUATION_PORT',
);

export interface PricingPromotionEvaluationLineInput {
  readonly branchMenuItemId: string;
  readonly menuItemId: string | null;
  readonly quantity: number;
  readonly isOrderable: boolean;
}

export interface EvaluatePricingPromotionsInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly fulfillmentType: FulfillmentType;
  readonly customerId: string | null;
  readonly itemsSubtotalInToman: number;
  readonly lines: readonly PricingPromotionEvaluationLineInput[];
  readonly couponCodes?: readonly string[];
  readonly evaluatedAt?: Date;
}

export interface PricingCouponOutcome {
  readonly submittedCode: string;
  readonly normalizedCode: string | null;
  readonly couponId: string | null;
  readonly promotionId: string | null;
  readonly isValid: boolean;
  readonly applied: boolean;
  readonly deduplicatedWithAutomatic: boolean;
  readonly rejectionReason: string | null;
}

export interface EvaluatePricingPromotionsResult {
  readonly evaluatedAt: Date;
  readonly instructions: readonly PricingDiscountInstructionInput[];
  readonly couponOutcomes: readonly PricingCouponOutcome[];
}

export interface ReservePricingCouponsInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly customerId: string | null;
  readonly couponCodes: readonly string[];
  readonly reservationKey: string;
  readonly referenceType: string;
  readonly referenceId?: string | null;
  readonly ttlSeconds?: number;
  readonly now?: Date;
}

export interface ReleasePricingCouponsInput {
  readonly organizationId: string;
  readonly reservationKey: string;
  readonly reason?: string | null;
  readonly now?: Date;
}

export interface PricingPromotionEvaluationPort {
  evaluatePromotions(
    input: EvaluatePricingPromotionsInput,
  ): Promise<EvaluatePricingPromotionsResult>;

  reserveCoupons(input: ReservePricingCouponsInput): Promise<void>;

  releaseCoupons(input: ReleasePricingCouponsInput): Promise<void>;
}
