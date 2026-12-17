import type { PricingQuoteLineRequest } from '../../../contracts/pricing-quote.contract.js';
import type { FulfillmentType } from '../../../domain/types/fulfillment-type.type.js';
import type { QuotePurpose } from '../../../domain/types/quote-purpose.type.js';

export interface IssuePriceQuoteCommandInput {
  readonly branchId: string;
  readonly purpose?: QuotePurpose;
  readonly fulfillmentType?: FulfillmentType;
  readonly requestedByUserId?: string | null;
  readonly idempotencyKey?: string | null;
  readonly cartId?: string | null;
  readonly couponCodes?: readonly string[];
  readonly items: readonly PricingQuoteLineRequest[];
}

export class IssuePriceQuoteCommand {
  constructor(readonly input: IssuePriceQuoteCommandInput) {}
}
