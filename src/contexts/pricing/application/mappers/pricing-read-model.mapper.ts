import type { BranchPricingPolicy } from '../../domain/entities/branch-pricing-policy.entity.js';
import type { PriceQuote } from '../../domain/entities/price-quote.entity.js';
import type {
  AppliedPromotionContractView,
  PriceQuoteContractView,
  PricingCouponOutcomeContractView,
} from '../../contracts/pricing-quote.contract.js';
import type { BranchPricingPolicyReadModel } from '../read-models/branch-pricing-policy.read-model.js';

export class PricingReadModelMapper {
  static toPolicyReadModel(
    policy: BranchPricingPolicy,
    isConfigured: boolean,
  ): BranchPricingPolicyReadModel {
    return {
      id: isConfigured ? policy.id : null,
      organizationId: policy.organizationId,
      branchId: policy.branchId,
      isConfigured,
      currency: policy.currency,
      taxRateBps: policy.taxRate.basisPoints,
      taxCalculationBasis: policy.taxCalculationBasis,
      roundingMode: policy.roundingMode,
      chargeRules: policy.chargeRules.map((rule) => ({
        code: rule.code,
        type: rule.type,
        label: rule.label,
        amountInToman: rule.amount.amountInToman,
        applicability: rule.applicability,
        taxable: rule.taxable,
        isEnabled: rule.isEnabled,
      })),
      version: policy.version,
      createdAt: isConfigured ? policy.createdAt : null,
      updatedAt: isConfigured ? policy.updatedAt : null,
    };
  }

  static toQuoteContractView(
    quote: PriceQuote,
    couponOutcomes: readonly PricingCouponOutcomeContractView[] = [],
  ): PriceQuoteContractView {
    return {
      quoteId: quote.id,
      organizationId: quote.organizationId,
      branchId: quote.branchId,
      isPolicyConfigured: quote.isPolicyConfigured,
      purpose: quote.purpose,
      fulfillmentType: quote.fulfillmentType,
      status: quote.status,
      couponUsageReservationKey: quote.couponUsageReservationKey,
      couponOutcomes: Object.freeze([...couponOutcomes]),
      lines: quote.lines.map((line) => ({
        branchMenuItemId: line.branchMenuItemId,
        menuItemId: line.menuItemId,
        quantity: line.quantity.value,
        basePriceInToman: line.resolvedPrice
          ? line.resolvedPrice.basePrice.amountInToman
          : null,
        branchOverridePriceInToman:
          line.resolvedPrice?.branchOverridePrice
            ? line.resolvedPrice.branchOverridePrice.amountInToman
            : null,
        effectiveUnitPriceInToman: line.resolvedPrice
          ? line.resolvedPrice.effectivePrice.amountInToman
          : null,
        priceSource: line.resolvedPrice ? line.resolvedPrice.source : null,
        lineTotalInToman: line.lineTotal ? line.lineTotal.amountInToman : null,
        lineDiscountTotalInToman: line.lineDiscountTotal
          ? line.lineDiscountTotal.amountInToman
          : null,
        orderDiscountAllocatedInToman: line.orderDiscountAllocated
          ? line.orderDiscountAllocated.amountInToman
          : null,
        totalDiscountInToman: line.totalDiscount
          ? line.totalDiscount.amountInToman
          : null,
        discountedLineTotalInToman: line.discountedLineTotal
          ? line.discountedLineTotal.amountInToman
          : null,
        isOrderable: line.isOrderable,
        includedInSubtotal: line.includedInSubtotal,
        unavailableReason: line.unavailableReason,
      })),
      breakdown: {
        currency: quote.breakdown.currency,
        itemsSubtotalInToman: quote.breakdown.itemsSubtotal.amountInToman,
        lineDiscountsTotalInToman:
          quote.breakdown.lineDiscountsTotal.amountInToman,
        orderDiscountsTotalInToman:
          quote.breakdown.orderDiscountsTotal.amountInToman,
        discountsTotalInToman: quote.breakdown.discountsTotal.amountInToman,
        discountedItemsSubtotalInToman:
          quote.breakdown.discountedItemsSubtotal.amountInToman,
        appliedPromotions: quote.breakdown.appliedPromotions.map(
          (promo): AppliedPromotionContractView => ({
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
            discountAmountInToman: promo.discountAmount.amountInToman,
            lineAllocations: promo.lineAllocations.map((allocation) => ({
              branchMenuItemId: allocation.branchMenuItemId,
              allocatedDiscountInToman:
                allocation.allocatedDiscount.amountInToman,
            })),
          }),
        ),
        charges: quote.breakdown.charges.map((charge) => ({
          code: charge.code,
          type: charge.type,
          label: charge.label,
          amountInToman: charge.amount.amountInToman,
          taxable: charge.taxable,
        })),
        chargesTotalInToman: quote.breakdown.chargesTotal.amountInToman,
        tax: {
          rateBasisPoints: quote.breakdown.taxSummary.taxRate.basisPoints,
          basis: quote.breakdown.taxSummary.basis,
          roundingMode: quote.breakdown.taxSummary.roundingMode,
          taxableAmountInToman:
            quote.breakdown.taxSummary.taxableAmount.amountInToman,
          taxAmountInToman: quote.breakdown.taxSummary.taxAmount.amountInToman,
        },
        finalTotalInToman: quote.breakdown.finalTotal.amountInToman,
        orderableItemsCount: quote.breakdown.orderableItemsCount,
        unavailableItemsCount: quote.breakdown.unavailableItemsCount,
        totalQuantity: quote.breakdown.totalQuantity,
      },
      createdAt: quote.createdAt,
    };
  }
}
