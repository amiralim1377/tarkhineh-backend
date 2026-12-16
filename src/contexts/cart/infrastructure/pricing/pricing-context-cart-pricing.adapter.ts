import { Inject, Injectable } from '@nestjs/common';
import {
  PRICING_QUOTE_SERVICE,
  type PriceQuoteContractView,
  type PricingQuoteService,
} from '../../../pricing/contracts/pricing-quote.contract.js';
import type {
  CalculateCartPricingInput,
  CartPricedLineSnapshot,
  CartPricingPort,
  CartPricingSnapshot,
} from '../../application/ports/cart-pricing.port.js';

@Injectable()
export class PricingContextCartPricingAdapter implements CartPricingPort {
  constructor(
    @Inject(PRICING_QUOTE_SERVICE)
    private readonly pricingQuoteService: PricingQuoteService,
  ) {}

  createEmptyPricing(): CartPricingSnapshot {
    return this.toCartPricingSnapshot(
      this.pricingQuoteService.createEmptyQuote(),
    );
  }

  async calculateCartPricing(
    input: CalculateCartPricingInput,
  ): Promise<CartPricingSnapshot> {
    const quote = await this.pricingQuoteService.calculateCartQuote({
      branchId: input.branchId,
      cartId: input.cartId,
      items: input.items,
    });

    return this.toCartPricingSnapshot(quote);
  }

  private toCartPricingSnapshot(
    quote: PriceQuoteContractView,
  ): CartPricingSnapshot {
    const linesByBranchMenuItemId = new Map<string, CartPricedLineSnapshot>();

    for (const line of quote.lines) {
      linesByBranchMenuItemId.set(line.branchMenuItemId, {
        unitPriceInToman: line.effectiveUnitPriceInToman,
        lineTotalInToman: line.lineTotalInToman,
      });
    }

    return {
      summary: {
        quoteId: quote.quoteId,
        currency: quote.breakdown.currency,
        subtotalInToman: quote.breakdown.itemsSubtotalInToman,
        chargesTotalInToman: quote.breakdown.chargesTotalInToman,
        taxInToman: quote.breakdown.tax.taxAmountInToman,
        totalInToman: quote.breakdown.finalTotalInToman,
        charges: quote.breakdown.charges.map((charge) => ({
          code: charge.code,
          type: charge.type,
          label: charge.label,
          amountInToman: charge.amountInToman,
          taxable: charge.taxable,
        })),
        tax: {
          rateBasisPoints: quote.breakdown.tax.rateBasisPoints,
          basis: quote.breakdown.tax.basis,
          roundingMode: quote.breakdown.tax.roundingMode,
          taxableAmountInToman: quote.breakdown.tax.taxableAmountInToman,
          taxAmountInToman: quote.breakdown.tax.taxAmountInToman,
        },
      },
      linesByBranchMenuItemId,
    };
  }
}
