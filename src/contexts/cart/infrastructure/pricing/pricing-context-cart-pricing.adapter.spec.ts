import { describe, expect, it, vi } from 'vitest';
import type {
  PriceQuoteContractView,
  PricingQuoteService,
} from '../../../pricing/contracts/pricing-quote.contract.js';
import { PricingContextCartPricingAdapter } from './pricing-context-cart-pricing.adapter.js';

describe('PricingContextCartPricingAdapter', () => {
  it('preserves line-level orderability, unavailable reason, fulfillment, and policy configuration metadata from Pricing', async () => {
    const quote: PriceQuoteContractView = {
      quoteId: 'quote-1',
      organizationId: 'org-1',
      branchId: 'branch-1',
      isPolicyConfigured: true,
      purpose: 'CART_PREVIEW',
      fulfillmentType: 'UNSPECIFIED',
      status: 'CALCULATED',
      couponUsageReservationKey: null,
      couponOutcomes: [],
      lines: [
        {
          branchMenuItemId: 'bmi-1',
          menuItemId: 'mi-1',
          quantity: 2,
          basePriceInToman: 250_000,
          branchOverridePriceInToman: null,
          effectiveUnitPriceInToman: 250_000,
          priceSource: 'BASE_PRICE',
          lineTotalInToman: 500_000,
          lineDiscountTotalInToman: 0,
          orderDiscountAllocatedInToman: 0,
          totalDiscountInToman: 0,
          discountedLineTotalInToman: 500_000,
          isOrderable: true,
          includedInSubtotal: true,
          unavailableReason: null,
        },
        {
          branchMenuItemId: 'bmi-2',
          menuItemId: 'mi-2',
          quantity: 1,
          basePriceInToman: 120_000,
          branchOverridePriceInToman: null,
          effectiveUnitPriceInToman: 120_000,
          priceSource: 'BASE_PRICE',
          lineTotalInToman: 120_000,
          lineDiscountTotalInToman: null,
          orderDiscountAllocatedInToman: null,
          totalDiscountInToman: null,
          discountedLineTotalInToman: null,
          isOrderable: false,
          includedInSubtotal: false,
          unavailableReason: 'MENU_ITEM_INACTIVE',
        },
      ],
      breakdown: {
        currency: 'TOMAN',
        itemsSubtotalInToman: 500_000,
        lineDiscountsTotalInToman: 0,
        orderDiscountsTotalInToman: 0,
        discountsTotalInToman: 0,
        discountedItemsSubtotalInToman: 500_000,
        appliedPromotions: [],
        charges: [
          {
            code: 'PACKAGING',
            type: 'PACKAGING',
            label: 'Packaging',
            amountInToman: 10_000,
            taxable: false,
          },
        ],
        chargesTotalInToman: 10_000,
        tax: {
          rateBasisPoints: 900,
          basis: 'ITEMS_SUBTOTAL',
          roundingMode: 'HALF_UP',
          taxableAmountInToman: 500_000,
          taxAmountInToman: 45_000,
        },
        finalTotalInToman: 555_000,
        orderableItemsCount: 1,
        unavailableItemsCount: 1,
        totalQuantity: 3,
      },
      createdAt: new Date('2026-12-10T10:00:00.000Z'),
    };

    const pricingService: PricingQuoteService = {
      createEmptyQuote: vi.fn(),
      calculateCartQuote: vi.fn().mockResolvedValue(quote),
      issueOrderQuote: vi.fn(),
    };

    const adapter = new PricingContextCartPricingAdapter(pricingService);
    const snapshot = await adapter.calculateCartPricing({
      branchId: 'branch-1',
      cartId: 'cart-1',
      items: [
        { branchMenuItemId: 'bmi-1', quantity: 2 },
        { branchMenuItemId: 'bmi-2', quantity: 1 },
      ],
    });

    expect(snapshot.summary.fulfillmentType).toBe('UNSPECIFIED');
    expect(snapshot.summary.isPolicyConfigured).toBe(true);
    expect(snapshot.summary.isPreliminaryEstimate).toBe(true);
    expect(snapshot.summary.totalInToman).toBe(555_000);
    expect(snapshot.linesByBranchMenuItemId.get('bmi-1')).toEqual({
      menuItemId: 'mi-1',
      unitPriceInToman: 250_000,
      lineTotalInToman: 500_000,
      discountTotalInToman: 0,
      discountedLineTotalInToman: 500_000,
      isOrderable: true,
      includedInSubtotal: true,
      unavailableReason: null,
    });
    expect(snapshot.linesByBranchMenuItemId.get('bmi-2')).toEqual({
      menuItemId: 'mi-2',
      unitPriceInToman: 120_000,
      lineTotalInToman: 120_000,
      discountTotalInToman: null,
      discountedLineTotalInToman: null,
      isOrderable: false,
      includedInSubtotal: false,
      unavailableReason: 'MENU_ITEM_INACTIVE',
    });
  });
});
