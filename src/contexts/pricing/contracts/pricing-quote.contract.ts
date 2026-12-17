import type { ChargeType } from '../domain/types/charge-type.type.js';
import type { FulfillmentType } from '../domain/types/fulfillment-type.type.js';
import type { PriceQuoteStatus } from '../domain/types/price-quote-status.type.js';
import type { PriceSource } from '../domain/types/price-source.type.js';
import type { PricingCurrency } from '../domain/types/pricing-currency.type.js';
import type { QuotePurpose } from '../domain/types/quote-purpose.type.js';
import type { RoundingMode } from '../domain/types/rounding-mode.type.js';
import type { TaxCalculationBasis } from '../domain/types/tax-calculation-basis.type.js';

export const PRICING_QUOTE_SERVICE = Symbol('PRICING_QUOTE_SERVICE');

export interface PricingQuoteLineRequest {
  readonly branchMenuItemId: string;
  readonly quantity: number;
}

export interface PricingExplicitChargeRequest {
  readonly code: string;
  readonly type: ChargeType;
  readonly label: string;
  readonly amountInToman: number;
  readonly taxable: boolean;
}

export interface CalculateCartQuoteContractInput {
  readonly branchId: string | null;
  readonly cartId?: string | null;
  readonly customerId?: string | null;
  readonly fulfillmentType?: FulfillmentType;
  readonly couponCodes?: readonly string[];
  readonly items: readonly PricingQuoteLineRequest[];
}

export interface IssueOrderQuoteUsageReservationInput {
  readonly reservationKey: string;
  readonly referenceType: string;
  readonly referenceId?: string | null;
  readonly ttlSeconds?: number;
}

export interface IssueOrderQuoteContractInput {
  readonly branchId: string;
  readonly cartId?: string | null;
  readonly requestedByUserId?: string | null;
  readonly idempotencyKey?: string | null;
  readonly fulfillmentType?: FulfillmentType;
  readonly explicitCharges?: readonly PricingExplicitChargeRequest[];
  readonly couponCodes?: readonly string[];
  readonly usageReservation?: IssueOrderQuoteUsageReservationInput;
  readonly items: readonly PricingQuoteLineRequest[];
}

export interface PricedLineItemContractView {
  readonly branchMenuItemId: string;
  readonly menuItemId: string | null;
  readonly quantity: number;
  readonly basePriceInToman: number | null;
  readonly branchOverridePriceInToman: number | null;
  readonly effectiveUnitPriceInToman: number | null;
  readonly priceSource: PriceSource | null;
  readonly lineTotalInToman: number | null;
  readonly lineDiscountTotalInToman: number | null;
  readonly orderDiscountAllocatedInToman: number | null;
  readonly totalDiscountInToman: number | null;
  readonly discountedLineTotalInToman: number | null;
  readonly isOrderable: boolean;
  readonly includedInSubtotal: boolean;
  readonly unavailableReason: string | null;
}

export interface PromotionLineAllocationContractView {
  readonly branchMenuItemId: string;
  readonly allocatedDiscountInToman: number;
}

export interface AppliedPromotionContractView {
  readonly promotionId: string;
  readonly promotionName: string;
  readonly promotionVersion: number;
  readonly campaignId: string | null;
  readonly campaignName: string | null;
  readonly activationSource: 'AUTOMATIC' | 'COUPON';
  readonly couponId: string | null;
  readonly couponCode: string | null;
  readonly targetType: 'PRODUCT' | 'CATEGORY' | 'ORDER';
  readonly effectType: 'PERCENTAGE' | 'FIXED_AMOUNT';
  readonly percentageBps: number | null;
  readonly fixedAmountInToman: number | null;
  readonly applicationBasis:
    | 'PER_ELIGIBLE_UNIT'
    | 'ONCE_PER_ELIGIBLE_LINE'
    | 'ONCE_PER_ORDER'
    | null;
  readonly maxDiscountAmountInToman: number | null;
  readonly priority: number;
  readonly stackingMode: 'COMBINABLE' | 'EXCLUSIVE' | 'EXCLUSIVE_IN_GROUP';
  readonly exclusivityGroup: string | null;
  readonly discountAmountInToman: number;
  readonly lineAllocations: readonly PromotionLineAllocationContractView[];
}

export interface PricingCouponOutcomeContractView {
  readonly submittedCode: string;
  readonly normalizedCode: string | null;
  readonly couponId: string | null;
  readonly promotionId: string | null;
  readonly isValid: boolean;
  readonly applied: boolean;
  readonly deduplicatedWithAutomatic: boolean;
  readonly rejectionReason: string | null;
}

export interface AppliedChargeContractView {
  readonly code: string;
  readonly type: ChargeType;
  readonly label: string;
  readonly amountInToman: number;
  readonly taxable: boolean;
}

export interface TaxSummaryContractView {
  readonly rateBasisPoints: number;
  readonly basis: TaxCalculationBasis;
  readonly roundingMode: RoundingMode;
  readonly taxableAmountInToman: number;
  readonly taxAmountInToman: number;
}

export interface PriceBreakdownContractView {
  readonly currency: PricingCurrency;
  readonly itemsSubtotalInToman: number;
  readonly lineDiscountsTotalInToman: number;
  readonly orderDiscountsTotalInToman: number;
  readonly discountsTotalInToman: number;
  readonly discountedItemsSubtotalInToman: number;
  readonly appliedPromotions: readonly AppliedPromotionContractView[];
  readonly charges: readonly AppliedChargeContractView[];
  readonly chargesTotalInToman: number;
  readonly tax: TaxSummaryContractView;
  readonly finalTotalInToman: number;
  readonly orderableItemsCount: number;
  readonly unavailableItemsCount: number;
  readonly totalQuantity: number;
}

export interface PriceQuoteContractView {
  readonly quoteId: string;
  readonly organizationId: string | null;
  readonly branchId: string | null;
  readonly isPolicyConfigured: boolean;
  readonly purpose: QuotePurpose;
  readonly fulfillmentType: FulfillmentType;
  readonly status: PriceQuoteStatus;
  readonly usageReservationKey: string | null;
  readonly couponOutcomes: readonly PricingCouponOutcomeContractView[];
  readonly lines: readonly PricedLineItemContractView[];
  readonly breakdown: PriceBreakdownContractView;
  readonly createdAt: Date;
}

export interface PricingQuoteService {
  createEmptyQuote(): PriceQuoteContractView;

  calculateCartQuote(
    input: CalculateCartQuoteContractInput,
  ): Promise<PriceQuoteContractView>;

  issueOrderQuote(
    input: IssueOrderQuoteContractInput,
  ): Promise<PriceQuoteContractView>;
}
