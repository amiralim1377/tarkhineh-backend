import { describe, expect, it } from 'vitest';
import { BranchPricingPolicy } from '../entities/branch-pricing-policy.entity.js';
import { FULFILLMENT_TYPE } from '../types/fulfillment-type.type.js';
import { PRICE_QUOTE_STATUS } from '../types/price-quote-status.type.js';
import { QUOTE_PURPOSE } from '../types/quote-purpose.type.js';
import { ROUNDING_MODE } from '../types/rounding-mode.type.js';
import { TAX_CALCULATION_BASIS } from '../types/tax-calculation-basis.type.js';
import {
  PricingCalculationDomainService,
  type PricingDiscountInstructionInput,
} from './pricing-calculation.domain-service.js';

describe('PricingCalculationDomainService — Promotion Discount Calculations & Allocations', () => {
  const service = new PricingCalculationDomainService();
  const now = new Date('2026-07-10T10:00:00.000Z');

  function makePolicy(taxRateBps = 900) {
    return BranchPricingPolicy.create({
      organizationId: 'org-1',
      branchId: 'branch-1',
      taxRateBps,
      taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
      roundingMode: ROUNDING_MODE.HALF_UP,
      chargeRules: [],
      now,
    });
  }

  it('applies product percentage capped by maxDiscountAmountInToman with exact Hamilton remainder allocation and computes tax on post-discount subtotal', () => {
    // Line 1: 2 x 100,000 = 200,000 (20% raw = 40,000)
    // Line 2: 1 x 150,000 = 150,000 (20% raw = 30,000)
    // Total raw = 70,000, cap = 50,000 -> allocated proportionally:
    // Line 1: (50_000 * 40_000) / 70_000 = 28571 r 30_000 -> +1 (tie-break larger rem 30_000) = 28,572
    // Line 2: (50_000 * 30_000) / 70_000 = 21428 r 40_000? Wait: 1_500_000_000 % 70_000 = 40_000 -> Line 2 has larger remainder (40_000 > 30_000)!
    // So Line 2 gets 21,429 and Line 1 gets 28,571 -> sum = 50,000 exact!
    // Discounted subtotal: 350,000 - 50,000 = 300,000. 9% tax = 27,000. Final = 327,000.
    const instruction: PricingDiscountInstructionInput = {
      promotionId: 'promo-cap',
      promotionName: '20% up to 50k',
      promotionVersion: 2,
      campaignId: null,
      campaignName: null,
      activationSource: 'AUTOMATIC',
      couponId: null,
      couponCode: null,
      targetType: 'CATEGORY',
      eligibleBranchMenuItemIds: ['bmi-1', 'bmi-2'],
      effectType: 'PERCENTAGE',
      percentageBps: 2000,
      fixedAmountInToman: null,
      applicationBasis: null,
      maxDiscountAmountInToman: 50_000,
      priority: 100,
      stackingMode: 'COMBINABLE',
      exclusivityGroup: null,
    };

    const quote = service.calculateQuote({
      organizationId: 'org-1',
      branchId: 'branch-1',
      purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
      fulfillmentType: FULFILLMENT_TYPE.DELIVERY,
      usageReservationKey: 'res-test-1',
      allowNonOrderableItems: false,
      branchPolicy: makePolicy(900),
      discountInstructions: [instruction],
      status: PRICE_QUOTE_STATUS.ISSUED,
      now,
      lines: [
        {
          branchMenuItemId: 'bmi-1',
          quantity: 2,
          offering: {
            branchMenuItemId: 'bmi-1',
            menuItemId: 'mi-1',
            organizationId: 'org-1',
            branchId: 'branch-1',
            basePriceInToman: 100_000,
            priceOverrideInToman: null,
            isOrderable: true,
            unavailableReason: null,
          },
        },
        {
          branchMenuItemId: 'bmi-2',
          quantity: 1,
          offering: {
            branchMenuItemId: 'bmi-2',
            menuItemId: 'mi-2',
            organizationId: 'org-1',
            branchId: 'branch-1',
            basePriceInToman: 150_000,
            priceOverrideInToman: null,
            isOrderable: true,
            unavailableReason: null,
          },
        },
      ],
    });

    expect(quote.breakdown.itemsSubtotal.amountInToman).toBe(350_000);
    expect(quote.breakdown.lineDiscountsTotal.amountInToman).toBe(50_000);
    expect(quote.breakdown.discountsTotal.amountInToman).toBe(50_000);
    expect(quote.breakdown.discountedItemsSubtotal.amountInToman).toBe(300_000);
    expect(quote.breakdown.taxSummary.taxableAmount.amountInToman).toBe(300_000);
    expect(quote.breakdown.taxSummary.taxAmount.amountInToman).toBe(27_000);
    expect(quote.breakdown.finalTotal.amountInToman).toBe(327_000);

    expect(quote.lines[0].lineDiscountTotal?.amountInToman).toBe(28_571);
    expect(quote.lines[1].lineDiscountTotal?.amountInToman).toBe(21_429);
    expect(quote.breakdown.appliedPromotions[0].promotionVersion).toBe(2);
    expect(quote.breakdown.appliedPromotions[0].discountAmount.amountInToman).toBe(
      50_000,
    );
  });

  it('distinguishes PER_ELIGIBLE_UNIT vs ONCE_PER_ELIGIBLE_LINE fixed discounts and allocates ONCE_PER_ORDER after line discounts without negative prices', () => {
    const linePerUnit: PricingDiscountInstructionInput = {
      promotionId: 'promo-unit',
      promotionName: '20k per unit on bmi-1',
      campaignId: null,
      campaignName: null,
      activationSource: 'AUTOMATIC',
      couponId: null,
      couponCode: null,
      targetType: 'PRODUCT',
      eligibleBranchMenuItemIds: ['bmi-1'],
      effectType: 'FIXED_AMOUNT',
      percentageBps: null,
      fixedAmountInToman: 20_000,
      applicationBasis: 'PER_ELIGIBLE_UNIT',
      maxDiscountAmountInToman: null,
      priority: 200,
      stackingMode: 'COMBINABLE',
      exclusivityGroup: null,
    };

    const linePerLine: PricingDiscountInstructionInput = {
      promotionId: 'promo-line',
      promotionName: '30k once on bmi-2',
      campaignId: null,
      campaignName: null,
      activationSource: 'COUPON',
      couponId: 'c-line',
      couponCode: 'LINE30',
      targetType: 'PRODUCT',
      eligibleBranchMenuItemIds: ['bmi-2'],
      effectType: 'FIXED_AMOUNT',
      percentageBps: null,
      fixedAmountInToman: 30_000,
      applicationBasis: 'ONCE_PER_ELIGIBLE_LINE',
      maxDiscountAmountInToman: null,
      priority: 150,
      stackingMode: 'COMBINABLE',
      exclusivityGroup: null,
    };

    // After line discounts:
    // bmi-1: 3 * 50,000 = 150,000 - (3 * 20,000 = 60,000) -> 90,000 remaining
    // bmi-2: 2 * 105,000 = 210,000 - 30,000 -> 180,000 remaining
    // Remaining subtotal = 270,000 (weights 90k and 180k -> 1:2 ratio!)
    // Order discount ONCE_PER_ORDER: 90,000 off -> allocated 30,000 to bmi-1 and 60,000 to bmi-2!
    const orderFixed: PricingDiscountInstructionInput = {
      promotionId: 'promo-order',
      promotionName: '90k off order',
      campaignId: null,
      campaignName: null,
      activationSource: 'COUPON',
      couponId: 'c-ord',
      couponCode: 'ORD90',
      targetType: 'ORDER',
      eligibleBranchMenuItemIds: ['bmi-1', 'bmi-2'],
      effectType: 'FIXED_AMOUNT',
      percentageBps: null,
      fixedAmountInToman: 90_000,
      applicationBasis: 'ONCE_PER_ORDER',
      maxDiscountAmountInToman: null,
      priority: 100,
      stackingMode: 'COMBINABLE',
      exclusivityGroup: null,
    };

    const quote = service.calculateQuote({
      organizationId: 'org-1',
      branchId: 'branch-1',
      purpose: QUOTE_PURPOSE.MANUAL_QUOTE,
      fulfillmentType: FULFILLMENT_TYPE.PICKUP,
      allowNonOrderableItems: false,
      branchPolicy: makePolicy(0),
      discountInstructions: [linePerUnit, linePerLine, orderFixed],
      now,
      lines: [
        {
          branchMenuItemId: 'bmi-1',
          quantity: 3,
          offering: {
            branchMenuItemId: 'bmi-1',
            menuItemId: 'mi-1',
            organizationId: 'org-1',
            branchId: 'branch-1',
            basePriceInToman: 50_000,
            priceOverrideInToman: null,
            isOrderable: true,
            unavailableReason: null,
          },
        },
        {
          branchMenuItemId: 'bmi-2',
          quantity: 2,
          offering: {
            branchMenuItemId: 'bmi-2',
            menuItemId: 'mi-2',
            organizationId: 'org-1',
            branchId: 'branch-1',
            basePriceInToman: 105_000,
            priceOverrideInToman: null,
            isOrderable: true,
            unavailableReason: null,
          },
        },
      ],
    });

    expect(quote.breakdown.itemsSubtotal.amountInToman).toBe(360_000);
    expect(quote.breakdown.lineDiscountsTotal.amountInToman).toBe(90_000);
    expect(quote.breakdown.orderDiscountsTotal.amountInToman).toBe(90_000);
    expect(quote.breakdown.discountsTotal.amountInToman).toBe(180_000);
    expect(quote.breakdown.discountedItemsSubtotal.amountInToman).toBe(180_000);
    expect(quote.breakdown.finalTotal.amountInToman).toBe(180_000);

    expect(quote.lines[0].lineDiscountTotal?.amountInToman).toBe(60_000);
    expect(quote.lines[0].orderDiscountAllocated?.amountInToman).toBe(30_000);
    expect(quote.lines[0].discountedLineTotal?.amountInToman).toBe(60_000);

    expect(quote.lines[1].lineDiscountTotal?.amountInToman).toBe(30_000);
    expect(quote.lines[1].orderDiscountAllocated?.amountInToman).toBe(60_000);
    expect(quote.lines[1].discountedLineTotal?.amountInToman).toBe(120_000);
  });

  it('clamps excessive fixed discounts to line and order totals without going negative', () => {
    const hugeFixed: PricingDiscountInstructionInput = {
      promotionId: 'promo-huge',
      promotionName: 'Huge Fixed Off',
      campaignId: null,
      campaignName: null,
      activationSource: 'AUTOMATIC',
      couponId: null,
      couponCode: null,
      targetType: 'ORDER',
      eligibleBranchMenuItemIds: ['bmi-1'],
      effectType: 'FIXED_AMOUNT',
      percentageBps: null,
      fixedAmountInToman: 999_999,
      applicationBasis: 'ONCE_PER_ORDER',
      maxDiscountAmountInToman: null,
      priority: 100,
      stackingMode: 'COMBINABLE',
      exclusivityGroup: null,
    };

    const quote = service.calculateQuote({
      organizationId: 'org-1',
      branchId: 'branch-1',
      purpose: QUOTE_PURPOSE.MANUAL_QUOTE,
      fulfillmentType: FULFILLMENT_TYPE.PICKUP,
      allowNonOrderableItems: false,
      branchPolicy: makePolicy(900),
      discountInstructions: [hugeFixed],
      now,
      lines: [
        {
          branchMenuItemId: 'bmi-1',
          quantity: 1,
          offering: {
            branchMenuItemId: 'bmi-1',
            menuItemId: 'mi-1',
            organizationId: 'org-1',
            branchId: 'branch-1',
            basePriceInToman: 40_000,
            priceOverrideInToman: null,
            isOrderable: true,
            unavailableReason: null,
          },
        },
      ],
    });

    expect(quote.breakdown.discountsTotal.amountInToman).toBe(40_000);
    expect(quote.breakdown.discountedItemsSubtotal.amountInToman).toBe(0);
    expect(quote.breakdown.taxSummary.taxAmount.amountInToman).toBe(0);
    expect(quote.breakdown.finalTotal.amountInToman).toBe(0);
    expect(quote.lines[0].discountedLineTotal?.amountInToman).toBe(0);
  });

  it('allocates ONCE_PER_ORDER fixed discount strictly across qualifying lines when targeting a PRODUCT or CATEGORY', () => {
    const categoryOnce: PricingDiscountInstructionInput = {
      promotionId: 'promo-cat-once',
      promotionName: '60k off Qualifying Pizzas Once Per Order',
      campaignId: null,
      campaignName: null,
      activationSource: 'COUPON',
      couponId: 'c-cat',
      couponCode: 'PIZZA60K',
      targetType: 'CATEGORY',
      eligibleBranchMenuItemIds: ['bmi-pizza-1', 'bmi-pizza-2'],
      effectType: 'FIXED_AMOUNT',
      percentageBps: null,
      fixedAmountInToman: 60_000,
      applicationBasis: 'ONCE_PER_ORDER',
      maxDiscountAmountInToman: null,
      priority: 100,
      stackingMode: 'COMBINABLE',
      exclusivityGroup: null,
    };

    const quote = service.calculateQuote({
      organizationId: 'org-1',
      branchId: 'branch-1',
      purpose: QUOTE_PURPOSE.MANUAL_QUOTE,
      fulfillmentType: FULFILLMENT_TYPE.DINE_IN,
      allowNonOrderableItems: false,
      branchPolicy: makePolicy(0),
      discountInstructions: [categoryOnce],
      now,
      lines: [
        {
          branchMenuItemId: 'bmi-pizza-1',
          quantity: 1,
          offering: {
            branchMenuItemId: 'bmi-pizza-1',
            menuItemId: 'mi-p1',
            organizationId: 'org-1',
            branchId: 'branch-1',
            basePriceInToman: 200_000,
            priceOverrideInToman: null,
            isOrderable: true,
            unavailableReason: null,
          },
        },
        {
          branchMenuItemId: 'bmi-pizza-2',
          quantity: 1,
          offering: {
            branchMenuItemId: 'bmi-pizza-2',
            menuItemId: 'mi-p2',
            organizationId: 'org-1',
            branchId: 'branch-1',
            basePriceInToman: 100_000,
            priceOverrideInToman: null,
            isOrderable: true,
            unavailableReason: null,
          },
        },
        {
          branchMenuItemId: 'bmi-drink',
          quantity: 1,
          offering: {
            branchMenuItemId: 'bmi-drink',
            menuItemId: 'mi-d1',
            organizationId: 'org-1',
            branchId: 'branch-1',
            basePriceInToman: 50_000,
            priceOverrideInToman: null,
            isOrderable: true,
            unavailableReason: null,
          },
        },
      ],
    });

    expect(quote.breakdown.lineDiscountsTotal.amountInToman).toBe(60_000);
    expect(quote.lines[0].lineDiscountTotal?.amountInToman).toBe(40_000);
    expect(quote.lines[1].lineDiscountTotal?.amountInToman).toBe(20_000);
    expect(quote.lines[2].lineDiscountTotal?.amountInToman).toBe(0);
    expect(quote.breakdown.finalTotal.amountInToman).toBe(290_000);
  });

  it('executes discounts in strict sequential priority order even when an ORDER promotion outranks a PRODUCT promotion', () => {
    // Line: 1 item x 100,000 = 100,000
    // Scenario 1: ORDER (priority 300): fixed 40,000 off -> remaining 60,000
    //             then PRODUCT (priority 100): 50% off remaining 60,000 -> 30,000 -> net 30,000
    const orderFirst: PricingDiscountInstructionInput = {
      promotionId: 'promo-order-high',
      promotionName: 'Order 40k Priority 300',
      promotionVersion: 1,
      campaignId: null,
      campaignName: null,
      activationSource: 'AUTOMATIC',
      couponId: null,
      couponCode: null,
      targetType: 'ORDER',
      eligibleBranchMenuItemIds: ['bmi-1'],
      effectType: 'FIXED_AMOUNT',
      percentageBps: null,
      fixedAmountInToman: 40_000,
      applicationBasis: 'ONCE_PER_ORDER',
      maxDiscountAmountInToman: null,
      priority: 300,
      stackingMode: 'COMBINABLE',
      exclusivityGroup: null,
    };

    const productSecond: PricingDiscountInstructionInput = {
      promotionId: 'promo-product-low',
      promotionName: 'Product 50% Priority 100',
      promotionVersion: 1,
      campaignId: null,
      campaignName: null,
      activationSource: 'AUTOMATIC',
      couponId: null,
      couponCode: null,
      targetType: 'PRODUCT',
      eligibleBranchMenuItemIds: ['bmi-1'],
      effectType: 'PERCENTAGE',
      percentageBps: 5000,
      fixedAmountInToman: null,
      applicationBasis: null,
      maxDiscountAmountInToman: null,
      priority: 100,
      stackingMode: 'COMBINABLE',
      exclusivityGroup: null,
    };

    const quoteOrderFirst = service.calculateQuote({
      organizationId: 'org-1',
      branchId: 'branch-1',
      purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
      fulfillmentType: FULFILLMENT_TYPE.DELIVERY,
      usageReservationKey: 'res-order-first',
      allowNonOrderableItems: false,
      branchPolicy: makePolicy(0),
      discountInstructions: [orderFirst, productSecond],
      status: PRICE_QUOTE_STATUS.ISSUED,
      now,
      lines: [
        {
          branchMenuItemId: 'bmi-1',
          quantity: 1,
          offering: {
            branchMenuItemId: 'bmi-1',
            menuItemId: 'mi-1',
            organizationId: 'org-1',
            branchId: 'branch-1',
            basePriceInToman: 100_000,
            priceOverrideInToman: null,
            isOrderable: true,
            unavailableReason: null,
          },
        },
      ],
    });

    expect(
      quoteOrderFirst.breakdown.appliedPromotions.map((p) => p.promotionId),
    ).toEqual(['promo-order-high', 'promo-product-low']);
    expect(quoteOrderFirst.breakdown.orderDiscountsTotal.amountInToman).toBe(
      40_000,
    );
    expect(quoteOrderFirst.breakdown.lineDiscountsTotal.amountInToman).toBe(
      30_000,
    );
    expect(quoteOrderFirst.breakdown.finalTotal.amountInToman).toBe(30_000);

    // Scenario 2: Reversed precedence -> PRODUCT 50% (off 100k = 50k), then ORDER 40k (off 50k -> net 10k)
    const quoteProductFirst = service.calculateQuote({
      organizationId: 'org-1',
      branchId: 'branch-1',
      purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
      fulfillmentType: FULFILLMENT_TYPE.DELIVERY,
      usageReservationKey: 'res-product-first',
      allowNonOrderableItems: false,
      branchPolicy: makePolicy(0),
      discountInstructions: [
        { ...productSecond, priority: 300 },
        { ...orderFirst, priority: 100 },
      ],
      status: PRICE_QUOTE_STATUS.ISSUED,
      now,
      lines: [
        {
          branchMenuItemId: 'bmi-1',
          quantity: 1,
          offering: {
            branchMenuItemId: 'bmi-1',
            menuItemId: 'mi-1',
            organizationId: 'org-1',
            branchId: 'branch-1',
            basePriceInToman: 100_000,
            priceOverrideInToman: null,
            isOrderable: true,
            unavailableReason: null,
          },
        },
      ],
    });

    expect(
      quoteProductFirst.breakdown.appliedPromotions.map((p) => p.promotionId),
    ).toEqual(['promo-product-low', 'promo-order-high']);
    expect(quoteProductFirst.breakdown.lineDiscountsTotal.amountInToman).toBe(
      50_000,
    );
    expect(quoteProductFirst.breakdown.orderDiscountsTotal.amountInToman).toBe(
      40_000,
    );
    expect(quoteProductFirst.breakdown.finalTotal.amountInToman).toBe(10_000);
  });

  it('skips zero-remainder promotions after complete balance exhaustion and breaks equal Hamilton remainders deterministically', () => {
    const consumeAll: PricingDiscountInstructionInput = {
      promotionId: 'promo-100',
      promotionName: 'Full 100k',
      promotionVersion: 1,
      campaignId: null,
      campaignName: null,
      activationSource: 'AUTOMATIC',
      couponId: null,
      couponCode: null,
      targetType: 'PRODUCT',
      eligibleBranchMenuItemIds: ['bmi-a', 'bmi-b'],
      effectType: 'PERCENTAGE',
      percentageBps: 10000,
      fixedAmountInToman: null,
      applicationBasis: null,
      maxDiscountAmountInToman: null,
      priority: 200,
      stackingMode: 'COMBINABLE',
      exclusivityGroup: null,
    };
    const trailingOrder: PricingDiscountInstructionInput = {
      promotionId: 'promo-trailing',
      promotionName: 'Trailing Order',
      promotionVersion: 1,
      campaignId: null,
      campaignName: null,
      activationSource: 'COUPON',
      couponId: 'c-1',
      couponCode: 'ZERO',
      targetType: 'ORDER',
      eligibleBranchMenuItemIds: ['bmi-a', 'bmi-b'],
      effectType: 'FIXED_AMOUNT',
      percentageBps: null,
      fixedAmountInToman: 50_000,
      applicationBasis: 'ONCE_PER_ORDER',
      maxDiscountAmountInToman: null,
      priority: 100,
      stackingMode: 'COMBINABLE',
      exclusivityGroup: null,
    };

    const consumedQuote = service.calculateQuote({
      organizationId: 'org-1',
      branchId: 'branch-1',
      purpose: QUOTE_PURPOSE.MANUAL_QUOTE,
      fulfillmentType: FULFILLMENT_TYPE.PICKUP,
      allowNonOrderableItems: false,
      branchPolicy: makePolicy(0),
      discountInstructions: [consumeAll, trailingOrder],
      now,
      lines: [
        {
          branchMenuItemId: 'bmi-a',
          quantity: 1,
          offering: {
            branchMenuItemId: 'bmi-a',
            menuItemId: 'mi-a',
            organizationId: 'org-1',
            branchId: 'branch-1',
            basePriceInToman: 100_000,
            priceOverrideInToman: null,
            isOrderable: true,
            unavailableReason: null,
          },
        },
        {
          branchMenuItemId: 'bmi-b',
          quantity: 1,
          offering: {
            branchMenuItemId: 'bmi-b',
            menuItemId: 'mi-b',
            organizationId: 'org-1',
            branchId: 'branch-1',
            basePriceInToman: 100_000,
            priceOverrideInToman: null,
            isOrderable: true,
            unavailableReason: null,
          },
        },
      ],
    });

    expect(
      consumedQuote.breakdown.appliedPromotions.map((p) => p.promotionId),
    ).toEqual(['promo-100']);
    expect(consumedQuote.breakdown.finalTotal.amountInToman).toBe(0);

    // Equal weights: two 100k items share odd discount 5,001 -> exact remainder 2,501 vs 2,500 by bmi ID
    const oddOrderDiscount: PricingDiscountInstructionInput = {
      ...trailingOrder,
      promotionId: 'promo-odd',
      fixedAmountInToman: 5_001,
    };

    const tieBroken = service.calculateQuote({
      organizationId: 'org-1',
      branchId: 'branch-1',
      purpose: QUOTE_PURPOSE.MANUAL_QUOTE,
      fulfillmentType: FULFILLMENT_TYPE.PICKUP,
      allowNonOrderableItems: false,
      branchPolicy: makePolicy(0),
      discountInstructions: [oddOrderDiscount],
      now,
      lines: [
        {
          branchMenuItemId: 'bmi-b',
          quantity: 1,
          offering: {
            branchMenuItemId: 'bmi-b',
            menuItemId: 'mi-b',
            organizationId: 'org-1',
            branchId: 'branch-1',
            basePriceInToman: 100_000,
            priceOverrideInToman: null,
            isOrderable: true,
            unavailableReason: null,
          },
        },
        {
          branchMenuItemId: 'bmi-a',
          quantity: 1,
          offering: {
            branchMenuItemId: 'bmi-a',
            menuItemId: 'mi-a',
            organizationId: 'org-1',
            branchId: 'branch-1',
            basePriceInToman: 100_000,
            priceOverrideInToman: null,
            isOrderable: true,
            unavailableReason: null,
          },
        },
      ],
    });

    const allocs = tieBroken.breakdown.appliedPromotions[0].lineAllocations;
    const allocatedSum = allocs.reduce(
      (s, a) => s + a.allocatedDiscount.amountInToman,
      0,
    );
    expect(allocatedSum).toBe(5_001);
    const byId = new Map(
      allocs.map((a) => [a.branchMenuItemId, a.allocatedDiscount.amountInToman]),
    );
    expect(byId.get('bmi-b')).toBe(2_501);
    expect(byId.get('bmi-a')).toBe(2_500);
  });

  it('produces identical integer Toman breakdowns across CART_PREVIEW and ORDER_CHECKOUT and reconciles line allocations strictly', () => {
    const policy = makePolicy(900);
    const instructions: PricingDiscountInstructionInput[] = [
      {
        promotionId: 'promo-line-override',
        promotionName: '15% off Main Dish (capped)',
        promotionVersion: 1,
        campaignId: 'camp-1',
        campaignName: 'Spring',
        activationSource: 'AUTOMATIC',
        couponId: null,
        couponCode: null,
        targetType: 'CATEGORY',
        eligibleBranchMenuItemIds: ['bmi-1', 'bmi-2'],
        effectType: 'PERCENTAGE',
        percentageBps: 1500,
        fixedAmountInToman: null,
        applicationBasis: null,
        maxDiscountAmountInToman: 55_003,
        priority: 200,
        stackingMode: 'COMBINABLE',
        exclusivityGroup: null,
      },
      {
        promotionId: 'promo-order-coupon',
        promotionName: '10% off Order',
        promotionVersion: 1,
        campaignId: null,
        campaignName: null,
        activationSource: 'COUPON',
        couponId: 'c-10',
        couponCode: 'SPRING10',
        targetType: 'ORDER',
        eligibleBranchMenuItemIds: ['bmi-1', 'bmi-2'],
        effectType: 'PERCENTAGE',
        percentageBps: 1000,
        fixedAmountInToman: null,
        applicationBasis: null,
        maxDiscountAmountInToman: null,
        priority: 100,
        stackingMode: 'COMBINABLE',
        exclusivityGroup: null,
      },
    ];
    const lines = [
      {
        branchMenuItemId: 'bmi-1',
        quantity: 3,
        offering: {
          branchMenuItemId: 'bmi-1',
          menuItemId: 'mi-1',
          organizationId: 'org-1',
          branchId: 'branch-1',
          basePriceInToman: 120_000,
          priceOverrideInToman: 105_005,
          isOrderable: true,
          unavailableReason: null,
        },
      },
      {
        branchMenuItemId: 'bmi-2',
        quantity: 2,
        offering: {
          branchMenuItemId: 'bmi-2',
          menuItemId: 'mi-2',
          organizationId: 'org-1',
          branchId: 'branch-1',
          basePriceInToman: 87_503,
          priceOverrideInToman: null,
          isOrderable: true,
          unavailableReason: null,
        },
      },
    ];

    const cartPreview = service.calculateQuote({
      organizationId: 'org-1',
      branchId: 'branch-1',
      purpose: QUOTE_PURPOSE.CART_PREVIEW,
      fulfillmentType: FULFILLMENT_TYPE.PICKUP,
      allowNonOrderableItems: true,
      branchPolicy: policy,
      discountInstructions: instructions,
      status: PRICE_QUOTE_STATUS.CALCULATED,
      now,
      lines,
    });
    const orderCheckout = service.calculateQuote({
      organizationId: 'org-1',
      branchId: 'branch-1',
      purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
      fulfillmentType: FULFILLMENT_TYPE.PICKUP,
      usageReservationKey: 'order:ord-parity',
      allowNonOrderableItems: false,
      branchPolicy: policy,
      discountInstructions: instructions,
      status: PRICE_QUOTE_STATUS.ISSUED,
      now,
      lines,
    });

    expect(cartPreview.breakdown.itemsSubtotal.amountInToman).toBe(
      orderCheckout.breakdown.itemsSubtotal.amountInToman,
    );
    expect(cartPreview.breakdown.discountsTotal.amountInToman).toBe(
      orderCheckout.breakdown.discountsTotal.amountInToman,
    );
    expect(cartPreview.breakdown.taxSummary.taxAmount.amountInToman).toBe(
      orderCheckout.breakdown.taxSummary.taxAmount.amountInToman,
    );
    expect(cartPreview.breakdown.finalTotal.amountInToman).toBe(
      orderCheckout.breakdown.finalTotal.amountInToman,
    );

    for (const promo of orderCheckout.breakdown.appliedPromotions) {
      const allocSum = promo.lineAllocations.reduce(
        (acc, alloc) => acc + alloc.allocatedDiscount.amountInToman,
        0,
      );
      expect(allocSum).toBe(promo.discountAmount.amountInToman);
    }
  });
});
