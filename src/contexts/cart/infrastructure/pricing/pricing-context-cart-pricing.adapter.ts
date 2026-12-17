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
import type { CartItemUnavailableReason } from '../../application/read-models/cart.read-model.js';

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
      customerId: input.customerId ?? null,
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
        menuItemId: line.menuItemId,
        unitPriceInToman: line.effectiveUnitPriceInToman,
        lineTotalInToman: line.lineTotalInToman,
        discountTotalInToman: line.totalDiscountInToman ?? null,
        discountedLineTotalInToman: line.discountedLineTotalInToman ?? null,
        isOrderable: line.isOrderable,
        includedInSubtotal: line.includedInSubtotal,
        unavailableReason:
          (line.unavailableReason as CartItemUnavailableReason | null) ?? null,
      });
    }

    return {
      summary: {
        quoteId: quote.quoteId,
        currency: quote.breakdown.currency,
        fulfillmentType: quote.fulfillmentType,
        isPolicyConfigured: quote.isPolicyConfigured,
        isPreliminaryEstimate:
          quote.fulfillmentType === 'UNSPECIFIED' || !quote.isPolicyConfigured,
        subtotalInToman: quote.breakdown.itemsSubtotalInToman,
        lineDiscountsTotalInToman:
          quote.breakdown.lineDiscountsTotalInToman ?? 0,
        orderDiscountsTotalInToman:
          quote.breakdown.orderDiscountsTotalInToman ?? 0,
        discountsTotalInToman: quote.breakdown.discountsTotalInToman ?? 0,
        discountedSubtotalInToman:
          quote.breakdown.discountedItemsSubtotalInToman ??
          quote.breakdown.itemsSubtotalInToman,
        appliedPromotions: (quote.breakdown.appliedPromotions ?? []).map(
          (promo) => ({
            promotionId: promo.promotionId,
            promotionName: promo.promotionName,
            activationSource: promo.activationSource,
            couponCode: promo.couponCode,
            targetType: promo.targetType,
            effectType: promo.effectType,
            discountAmountInToman: promo.discountAmountInToman,
          }),
        ),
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
