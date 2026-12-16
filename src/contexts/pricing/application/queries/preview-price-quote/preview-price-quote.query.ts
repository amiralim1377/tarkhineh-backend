import type {
  PricingExplicitChargeRequest,
  PricingQuoteLineRequest,
} from '../../../contracts/pricing-quote.contract.js';
import type { TaxOverrideInput } from '../../../domain/services/pricing-calculation.domain-service.js';
import type { FulfillmentType } from '../../../domain/types/fulfillment-type.type.js';
import type { QuotePurpose } from '../../../domain/types/quote-purpose.type.js';

export interface PreviewPriceQuoteQueryInput {
  readonly branchId: string;
  readonly purpose?: QuotePurpose;
  readonly fulfillmentType?: FulfillmentType;
  readonly allowNonOrderableItems?: boolean;
  readonly explicitCharges?: readonly PricingExplicitChargeRequest[];
  readonly taxOverride?: TaxOverrideInput | null;
  readonly items: readonly PricingQuoteLineRequest[];
}

export class PreviewPriceQuoteQuery {
  constructor(readonly input: PreviewPriceQuoteQueryInput) {}
}
