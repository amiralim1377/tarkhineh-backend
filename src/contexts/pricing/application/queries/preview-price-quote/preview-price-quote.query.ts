import type { PricingQuoteLineRequest } from '../../../contracts/pricing-quote.contract.js';
import type { FulfillmentType } from '../../../domain/types/fulfillment-type.type.js';
import type { QuotePurpose } from '../../../domain/types/quote-purpose.type.js';

export interface PreviewPriceQuoteQueryInput {
  readonly branchId: string;
  readonly customerId?: string | null;
  readonly purpose?: QuotePurpose;
  readonly fulfillmentType?: FulfillmentType;
  readonly allowNonOrderableItems?: boolean;
  readonly couponCodes?: readonly string[];
  readonly items: readonly PricingQuoteLineRequest[];
}

export class PreviewPriceQuoteQuery {
  constructor(readonly input: PreviewPriceQuoteQueryInput) {}
}
