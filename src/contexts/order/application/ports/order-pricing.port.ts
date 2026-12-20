import type { OrderFulfillmentType } from '../../domain/types/order-fulfillment-type.type.js';
import type {
  OrderChargeType,
  OrderCurrency,
  OrderPriceSource,
  OrderRoundingMode,
  OrderTaxCalculationBasis,
} from '../../domain/types/order-pricing-snapshot.type.js';
import type {
  OrderDiscountApplicationBasis,
  OrderDiscountEffectType,
  OrderDiscountTargetType,
  OrderPromotionActivationSource,
  OrderPromotionStackingMode,
} from '../../domain/types/order-promotion-snapshot.type.js';

export const ORDER_PRICING_PORT = Symbol('ORDER_PRICING_PORT');

export interface IssueOrderPricingQuoteItemInput {
  readonly branchMenuItemId: string;
  readonly quantity: number;
}

export interface IssueOrderPricingQuoteInput {
  readonly branchId: string;
  readonly cartId: string;
  readonly requestedByUserId: string;
  readonly idempotencyKey: string;
  readonly fulfillmentType: OrderFulfillmentType;
  readonly couponCodes?: readonly string[];
  readonly usageReservation: {
    readonly reservationKey: string;
    readonly referenceType: string;
    readonly referenceId: string;
    readonly ttlSeconds?: number;
  };
  readonly items: readonly IssueOrderPricingQuoteItemInput[];
}

export interface OrderPricingQuoteLineSnapshot {
  readonly branchMenuItemId: string;
  readonly menuItemId: string | null;
  readonly quantity: number;
  readonly basePriceInToman: number | null;
  readonly branchOverridePriceInToman: number | null;
  readonly effectiveUnitPriceInToman: number | null;
  readonly priceSource: OrderPriceSource | null;
  readonly lineTotalInToman: number | null;
  readonly lineDiscountTotalInToman: number | null;
  readonly orderDiscountAllocatedInToman: number | null;
  readonly totalDiscountInToman: number | null;
  readonly discountedLineTotalInToman: number | null;
  readonly isOrderable: boolean;
  readonly includedInSubtotal: boolean;
  readonly unavailableReason: string | null;
}

export interface OrderPricingQuoteAppliedChargeSnapshot {
  readonly code: string;
  readonly type: OrderChargeType;
  readonly label: string;
  readonly amountInToman: number;
  readonly taxable: boolean;
}

export interface OrderPricingQuoteLineAllocationSnapshot {
  readonly branchMenuItemId: string;
  readonly allocatedDiscountInToman: number;
}

export interface OrderPricingQuoteAppliedPromotionSnapshot {
  readonly promotionId: string;
  readonly promotionName: string;
  readonly promotionVersion: number;
  readonly campaignId: string | null;
  readonly campaignName: string | null;
  readonly activationSource: OrderPromotionActivationSource;
  readonly couponId: string | null;
  readonly couponCode: string | null;
  readonly targetType: OrderDiscountTargetType;
  readonly effectType: OrderDiscountEffectType;
  readonly percentageBps: number | null;
  readonly fixedAmountInToman: number | null;
  readonly applicationBasis: OrderDiscountApplicationBasis | null;
  readonly maxDiscountAmountInToman: number | null;
  readonly priority: number;
  readonly stackingMode: OrderPromotionStackingMode;
  readonly exclusivityGroup: string | null;
  readonly discountAmountInToman: number;
  readonly lineAllocations: readonly OrderPricingQuoteLineAllocationSnapshot[];
}

export interface IssuedOrderPricingQuote {
  readonly quoteId: string;
  readonly organizationId: string | null;
  readonly branchId: string | null;
  readonly isPolicyConfigured: boolean;
  readonly fulfillmentType: OrderFulfillmentType;
  readonly usageReservationKey: string | null;
  readonly itemsSubtotalInToman: number;
  readonly lineDiscountsTotalInToman: number;
  readonly orderDiscountsTotalInToman: number;
  readonly discountsTotalInToman: number;
  readonly discountedItemsSubtotalInToman: number;
  readonly chargesTotalInToman: number;
  readonly taxRateBps: number;
  readonly taxCalculationBasis: OrderTaxCalculationBasis;
  readonly roundingMode: OrderRoundingMode;
  readonly taxableAmountInToman: number;
  readonly taxAmountInToman: number;
  readonly finalTotalInToman: number;
  readonly currency: OrderCurrency;
  readonly appliedCharges: readonly OrderPricingQuoteAppliedChargeSnapshot[];
  readonly appliedPromotions: readonly OrderPricingQuoteAppliedPromotionSnapshot[];
  readonly lines: readonly OrderPricingQuoteLineSnapshot[];
}

export interface OrderPricingPort {
  issueOrderQuote(
    input: IssueOrderPricingQuoteInput,
  ): Promise<IssuedOrderPricingQuote>;
}
