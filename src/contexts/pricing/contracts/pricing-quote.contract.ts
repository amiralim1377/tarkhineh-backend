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
  readonly fulfillmentType?: FulfillmentType;
  readonly explicitCharges?: readonly PricingExplicitChargeRequest[];
  readonly items: readonly PricingQuoteLineRequest[];
}

export interface IssueOrderQuoteContractInput {
  readonly branchId: string;
  readonly cartId?: string | null;
  readonly requestedByUserId?: string | null;
  readonly fulfillmentType?: FulfillmentType;
  readonly explicitCharges?: readonly PricingExplicitChargeRequest[];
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
  readonly isOrderable: boolean;
  readonly includedInSubtotal: boolean;
  readonly unavailableReason: string | null;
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
  readonly purpose: QuotePurpose;
  readonly fulfillmentType: FulfillmentType;
  readonly status: PriceQuoteStatus;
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
