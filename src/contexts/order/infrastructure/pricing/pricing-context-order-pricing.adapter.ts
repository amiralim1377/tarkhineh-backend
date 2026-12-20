import { Inject, Injectable } from '@nestjs/common';

import {
  PRICING_QUOTE_SERVICE,
  type PricingQuoteService,
} from '../../../pricing/contracts/pricing-quote.contract.js';
import { OrderPricingQuoteInvalidError } from '../../application/errors/order-pricing-quote-invalid.error.js';
import type {
  IssueOrderPricingQuoteInput,
  IssuedOrderPricingQuote,
  OrderPricingPort,
} from '../../application/ports/order-pricing.port.js';
import {
  ORDER_FULFILLMENT_TYPE,
  type OrderFulfillmentType,
} from '../../domain/types/order-fulfillment-type.type.js';

@Injectable()
export class PricingContextOrderPricingAdapter implements OrderPricingPort {
  constructor(
    @Inject(PRICING_QUOTE_SERVICE)
    private readonly pricingQuoteService: PricingQuoteService,
  ) {}

  async issueOrderQuote(
    input: IssueOrderPricingQuoteInput,
  ): Promise<IssuedOrderPricingQuote> {
    const quote = await this.pricingQuoteService.issueOrderQuote({
      branchId: input.branchId,
      cartId: input.cartId,
      requestedByUserId: input.requestedByUserId,
      idempotencyKey: input.idempotencyKey,
      fulfillmentType: input.fulfillmentType,
      couponCodes: input.couponCodes,
      usageReservation: input.usageReservation,
      items: input.items,
    });

    if (
      !Object.values(ORDER_FULFILLMENT_TYPE).includes(
        quote.fulfillmentType as OrderFulfillmentType,
      )
    ) {
      throw new OrderPricingQuoteInvalidError(
        `PriceQuote returned invalid order fulfillment type "${quote.fulfillmentType}".`,
      );
    }

    return {
      quoteId: quote.quoteId,
      organizationId: quote.organizationId,
      branchId: quote.branchId,
      isPolicyConfigured: quote.isPolicyConfigured,
      fulfillmentType: quote.fulfillmentType as OrderFulfillmentType,
      usageReservationKey: quote.usageReservationKey,
      itemsSubtotalInToman: quote.breakdown.itemsSubtotalInToman,
      lineDiscountsTotalInToman: quote.breakdown.lineDiscountsTotalInToman,
      orderDiscountsTotalInToman: quote.breakdown.orderDiscountsTotalInToman,
      discountsTotalInToman: quote.breakdown.discountsTotalInToman,
      discountedItemsSubtotalInToman:
        quote.breakdown.discountedItemsSubtotalInToman,
      chargesTotalInToman: quote.breakdown.chargesTotalInToman,
      taxRateBps: quote.breakdown.tax.rateBasisPoints,
      taxCalculationBasis: quote.breakdown.tax.basis,
      roundingMode: quote.breakdown.tax.roundingMode,
      taxableAmountInToman: quote.breakdown.tax.taxableAmountInToman,
      taxAmountInToman: quote.breakdown.tax.taxAmountInToman,
      finalTotalInToman: quote.breakdown.finalTotalInToman,
      currency: quote.breakdown.currency,
      appliedCharges: quote.breakdown.charges.map((charge) => ({
        code: charge.code,
        type: charge.type,
        label: charge.label,
        amountInToman: charge.amountInToman,
        taxable: charge.taxable,
      })),
      appliedPromotions: quote.breakdown.appliedPromotions.map((promo) => ({
        promotionId: promo.promotionId,
        promotionName: promo.promotionName,
        promotionVersion: promo.promotionVersion,
        campaignId: promo.campaignId,
        campaignName: promo.campaignName,
        activationSource: promo.activationSource,
        couponId: promo.couponId,
        couponCode: promo.couponCode,
        targetType: promo.targetType,
        effectType: promo.effectType,
        percentageBps: promo.percentageBps,
        fixedAmountInToman: promo.fixedAmountInToman,
        applicationBasis: promo.applicationBasis,
        maxDiscountAmountInToman: promo.maxDiscountAmountInToman,
        priority: promo.priority,
        stackingMode: promo.stackingMode,
        exclusivityGroup: promo.exclusivityGroup,
        discountAmountInToman: promo.discountAmountInToman,
        lineAllocations: promo.lineAllocations.map((allocation) => ({
          branchMenuItemId: allocation.branchMenuItemId,
          allocatedDiscountInToman: allocation.allocatedDiscountInToman,
        })),
      })),
      lines: quote.lines.map((line) => ({
        branchMenuItemId: line.branchMenuItemId,
        menuItemId: line.menuItemId,
        quantity: line.quantity,
        basePriceInToman: line.basePriceInToman,
        branchOverridePriceInToman: line.branchOverridePriceInToman,
        effectiveUnitPriceInToman: line.effectiveUnitPriceInToman,
        priceSource: line.priceSource,
        lineTotalInToman: line.lineTotalInToman,
        lineDiscountTotalInToman: line.lineDiscountTotalInToman,
        orderDiscountAllocatedInToman: line.orderDiscountAllocatedInToman,
        totalDiscountInToman: line.totalDiscountInToman,
        discountedLineTotalInToman: line.discountedLineTotalInToman,
        isOrderable: line.isOrderable,
        includedInSubtotal: line.includedInSubtotal,
        unavailableReason: line.unavailableReason,
      })),
    };
  }
}
