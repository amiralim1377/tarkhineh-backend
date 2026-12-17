import { describe, expect, it } from 'vitest';
import { InvalidPricingDataError } from '../errors/invalid-pricing-data.error.js';
import { PRICING_ERROR_CODE } from '../errors/pricing-error-code.js';
import { EffectivePriceResolutionPolicy } from '../policies/effective-price-resolution.policy.js';
import { FULFILLMENT_TYPE } from '../types/fulfillment-type.type.js';
import { PRICE_QUOTE_STATUS } from '../types/price-quote-status.type.js';
import { PRICING_CURRENCY } from '../types/pricing-currency.type.js';
import { QUOTE_PURPOSE } from '../types/quote-purpose.type.js';
import { ROUNDING_MODE } from '../types/rounding-mode.type.js';
import { TAX_CALCULATION_BASIS } from '../types/tax-calculation-basis.type.js';
import { Money } from '../value-objects/money.vo.js';
import {
  AppliedPromotionSnapshot,
  PromotionLineAllocationSnapshot,
} from '../value-objects/applied-promotion-snapshot.vo.js';
import { PriceBreakdown } from '../value-objects/price-breakdown.vo.js';
import { PricedLineItem } from '../value-objects/priced-line-item.vo.js';
import { PricingQuantity } from '../value-objects/pricing-quantity.vo.js';
import { TaxRate } from '../value-objects/tax-rate.vo.js';
import { TaxSummary } from '../value-objects/tax-summary.vo.js';
import { PriceQuote } from './price-quote.entity.js';

describe('PriceQuote & PriceBreakdown invariants', () => {
  it('creates an empty cart preview quote with zero totals', () => {
    const quote = PriceQuote.empty(new Date('2026-12-10T10:00:00.000Z'));

    expect(quote.lines).toEqual([]);
    expect(quote.breakdown.itemsSubtotal.amountInToman).toBe(0);
    expect(quote.breakdown.finalTotal.amountInToman).toBe(0);
    expect(quote.status).toBe(PRICE_QUOTE_STATUS.CALCULATED);
  });

  it('rejects breakdowns where finalTotal does not match subtotal + charges + tax', () => {
    const subtotal = Money.fromToman(200_000);
    const zero = Money.zero();
    const taxSummary = TaxSummary.create({
      taxRate: TaxRate.fromBasisPoints(900),
      basis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
      roundingMode: ROUNDING_MODE.HALF_UP,
      taxableAmount: subtotal,
      taxAmount: Money.fromToman(18_000),
    });

    expect(() =>
      PriceBreakdown.create({
        currency: PRICING_CURRENCY.TOMAN,
        itemsSubtotal: subtotal,
        charges: [],
        chargesTotal: zero,
        taxSummary,
        finalTotal: Money.fromToman(200_000), // missing 18_000 tax
        orderableItemsCount: 1,
        unavailableItemsCount: 0,
        totalQuantity: 1,
      }),
    ).toThrow(InvalidPricingDataError);
  });

  it('rejects ORDER_CHECKOUT quote with zero orderable items', () => {
    const resolvedPrice = EffectivePriceResolutionPolicy.resolve({
      basePriceInToman: 150_000,
      priceOverrideInToman: null,
    });
    const unavailableLine = PricedLineItem.create({
      branchMenuItemId: 'bmi-1',
      menuItemId: 'mi-1',
      quantity: PricingQuantity.create(1),
      resolvedPrice,
      lineTotal: Money.fromToman(150_000),
      isOrderable: false,
      includedInSubtotal: false,
      unavailableReason: 'ITEM_UNAVAILABLE',
    });

    const zero = Money.zero();
    const taxSummary = TaxSummary.create({
      taxRate: TaxRate.zero(),
      basis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
      roundingMode: ROUNDING_MODE.HALF_UP,
      taxableAmount: zero,
      taxAmount: zero,
    });

    const breakdown = PriceBreakdown.create({
      currency: PRICING_CURRENCY.TOMAN,
      itemsSubtotal: zero,
      charges: [],
      chargesTotal: zero,
      taxSummary,
      finalTotal: zero,
      orderableItemsCount: 0,
      unavailableItemsCount: 1,
      totalQuantity: 1,
    });

    expect(() =>
      PriceQuote.create({
        organizationId: 'org-1',
        branchId: 'branch-1',
        isPolicyConfigured: true,
        purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
        fulfillmentType: FULFILLMENT_TYPE.DELIVERY,
        lines: [unavailableLine],
        breakdown,
        status: PRICE_QUOTE_STATUS.ISSUED,
      }),
    ).toThrow(InvalidPricingDataError);
  });

  it('rejects ISSUED quotes when branch pricing policy is not configured', () => {
    const resolvedPrice = EffectivePriceResolutionPolicy.resolve({
      basePriceInToman: 150_000,
      priceOverrideInToman: null,
    });
    const subtotal = Money.fromToman(150_000);
    const zero = Money.zero();
    const orderableLine = PricedLineItem.create({
      branchMenuItemId: 'bmi-1',
      menuItemId: 'mi-1',
      quantity: PricingQuantity.create(1),
      resolvedPrice,
      lineTotal: subtotal,
      isOrderable: true,
      includedInSubtotal: true,
      unavailableReason: null,
    });

    const taxSummary = TaxSummary.create({
      taxRate: TaxRate.zero(),
      basis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
      roundingMode: ROUNDING_MODE.HALF_UP,
      taxableAmount: subtotal,
      taxAmount: zero,
    });

    const breakdown = PriceBreakdown.create({
      currency: PRICING_CURRENCY.TOMAN,
      itemsSubtotal: subtotal,
      charges: [],
      chargesTotal: zero,
      taxSummary,
      finalTotal: subtotal,
      orderableItemsCount: 1,
      unavailableItemsCount: 0,
      totalQuantity: 1,
    });

    let err: unknown;
    try {
      PriceQuote.create({
        organizationId: 'org-1',
        branchId: 'branch-1',
        isPolicyConfigured: false,
        purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
        fulfillmentType: FULFILLMENT_TYPE.DELIVERY,
        lines: [orderableLine],
        breakdown,
        status: PRICE_QUOTE_STATUS.ISSUED,
      });
    } catch (error) {
      err = error;
    }

    expect(err).toBeInstanceOf(InvalidPricingDataError);
    expect((err as InvalidPricingDataError).code).toBe(
      PRICING_ERROR_CODE.POLICY_NOT_CONFIGURED,
    );

    const previewQuote = PriceQuote.create({
      organizationId: 'org-1',
      branchId: 'branch-1',
      isPolicyConfigured: false,
      purpose: QUOTE_PURPOSE.CART_PREVIEW,
      fulfillmentType: FULFILLMENT_TYPE.UNSPECIFIED,
      lines: [orderableLine],
      breakdown,
      status: PRICE_QUOTE_STATUS.CALCULATED,
    });
    expect(previewQuote.isPolicyConfigured).toBe(false);
  });

  it('enforces usageReservationKey on ISSUED ORDER_CHECKOUT with promotions, forbids MANUAL_QUOTE promotions, and enforces idempotency pair', () => {
    const resolvedPrice = EffectivePriceResolutionPolicy.resolve({
      basePriceInToman: 200_000,
      priceOverrideInToman: null,
    });
    const subtotal = Money.fromToman(200_000);
    const discount = Money.fromToman(20_000);
    const discountedSubtotal = Money.fromToman(180_000);
    const zero = Money.zero();
    const discountedLine = PricedLineItem.create({
      branchMenuItemId: 'bmi-1',
      menuItemId: 'mi-1',
      quantity: PricingQuantity.create(1),
      resolvedPrice,
      lineTotal: subtotal,
      lineDiscountTotal: discount,
      orderDiscountAllocated: zero,
      totalDiscount: discount,
      discountedLineTotal: discountedSubtotal,
      isOrderable: true,
      includedInSubtotal: true,
      unavailableReason: null,
    });
    const promoSnap = AppliedPromotionSnapshot.create({
      promotionId: 'promo-1',
      promotionName: 'Promo 10%',
      promotionVersion: 1,
      campaignId: null,
      campaignName: null,
      activationSource: 'COUPON',
      couponId: 'c-1',
      couponCode: 'SAVE10',
      targetType: 'PRODUCT',
      effectType: 'PERCENTAGE',
      percentageBps: 1000,
      fixedAmountInToman: null,
      applicationBasis: null,
      maxDiscountAmountInToman: null,
      priority: 100,
      stackingMode: 'COMBINABLE',
      exclusivityGroup: null,
      discountAmount: discount,
      lineAllocations: [
        PromotionLineAllocationSnapshot.create({
          branchMenuItemId: 'bmi-1',
          allocatedDiscount: discount,
        }),
      ],
    });
    const breakdown = PriceBreakdown.create({
      currency: PRICING_CURRENCY.TOMAN,
      itemsSubtotal: subtotal,
      lineDiscountsTotal: discount,
      orderDiscountsTotal: zero,
      discountsTotal: discount,
      discountedItemsSubtotal: discountedSubtotal,
      appliedPromotions: [promoSnap],
      charges: [],
      chargesTotal: zero,
      taxSummary: TaxSummary.create({
        taxRate: TaxRate.zero(),
        basis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
        roundingMode: ROUNDING_MODE.HALF_UP,
        taxableAmount: discountedSubtotal,
        taxAmount: zero,
      }),
      finalTotal: discountedSubtotal,
      orderableItemsCount: 1,
      unavailableItemsCount: 0,
      totalQuantity: 1,
    });

    expect(() =>
      PriceQuote.create({
        organizationId: 'org-1',
        branchId: 'branch-1',
        isPolicyConfigured: true,
        purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
        fulfillmentType: FULFILLMENT_TYPE.DELIVERY,
        lines: [discountedLine],
        breakdown,
        status: PRICE_QUOTE_STATUS.ISSUED,
      }),
    ).toThrow(InvalidPricingDataError);

    expect(() =>
      PriceQuote.create({
        organizationId: 'org-1',
        branchId: 'branch-1',
        isPolicyConfigured: true,
        purpose: QUOTE_PURPOSE.MANUAL_QUOTE,
        fulfillmentType: FULFILLMENT_TYPE.DELIVERY,
        usageReservationKey: 'manual-key',
        lines: [discountedLine],
        breakdown,
        status: PRICE_QUOTE_STATUS.ISSUED,
      }),
    ).toThrow(InvalidPricingDataError);

    expect(() =>
      PriceQuote.create({
        organizationId: 'org-1',
        branchId: 'branch-1',
        isPolicyConfigured: true,
        purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
        fulfillmentType: FULFILLMENT_TYPE.DELIVERY,
        usageReservationKey: 'res-1',
        idempotencyKey: 'idem-only',
        requestFingerprint: null,
        lines: [discountedLine],
        breakdown,
        status: PRICE_QUOTE_STATUS.ISSUED,
      }),
    ).toThrow(InvalidPricingDataError);
  });
});
