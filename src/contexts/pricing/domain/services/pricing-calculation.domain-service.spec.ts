import { describe, expect, it } from 'vitest';
import { BranchPricingPolicy } from '../entities/branch-pricing-policy.entity.js';
import { InvalidPricingDataError } from '../errors/invalid-pricing-data.error.js';
import { PricingBranchMismatchError } from '../errors/pricing-branch-mismatch.error.js';
import { PricingOfferingNotFoundError } from '../errors/pricing-offering-not-found.error.js';
import { PricingOfferingNotOrderableError } from '../errors/pricing-offering-not-orderable.error.js';
import { CHARGE_APPLICABILITY } from '../types/charge-applicability.type.js';
import { CHARGE_TYPE } from '../types/charge-type.type.js';
import { FULFILLMENT_TYPE } from '../types/fulfillment-type.type.js';
import { PRICE_SOURCE } from '../types/price-source.type.js';
import { QUOTE_PURPOSE } from '../types/quote-purpose.type.js';
import { ROUNDING_MODE } from '../types/rounding-mode.type.js';
import { TAX_CALCULATION_BASIS } from '../types/tax-calculation-basis.type.js';
import { PricingCalculationDomainService } from './pricing-calculation.domain-service.js';

describe('PricingCalculationDomainService', () => {
  const service = new PricingCalculationDomainService();
  const now = new Date('2026-12-10T10:00:00.000Z');

  it('calculates base price, branch override, line totals, subtotal, charges, and rounded tax', () => {
    const policy = BranchPricingPolicy.create({
      organizationId: 'org-1',
      branchId: 'branch-1',
      taxRateBps: 900, // 9%
      taxCalculationBasis: TAX_CALCULATION_BASIS.SUBTOTAL_AND_TAXABLE_CHARGES,
      roundingMode: ROUNDING_MODE.HALF_UP,
      chargeRules: [
        {
          code: 'PACKAGING',
          type: CHARGE_TYPE.PACKAGING,
          label: 'Packaging',
          amountInToman: 10_005, // makes taxable base end in 5 -> 900 bps tests rounding!
          applicability: CHARGE_APPLICABILITY.ALWAYS,
          taxable: true,
          isEnabled: true,
        },
        {
          code: 'DELIVERY',
          type: CHARGE_TYPE.DELIVERY,
          label: 'Delivery',
          amountInToman: 30_000,
          applicability: CHARGE_APPLICABILITY.DELIVERY_ONLY,
          taxable: false,
          isEnabled: true,
        },
      ],
      now,
    });

    const quote = service.calculateQuote({
      organizationId: 'org-1',
      branchId: 'branch-1',
      purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
      fulfillmentType: FULFILLMENT_TYPE.DELIVERY,
      allowNonOrderableItems: false,
      branchPolicy: policy,
      now,
      lines: [
        {
          branchMenuItemId: 'bmi-base',
          quantity: 2,
          offering: {
            branchMenuItemId: 'bmi-base',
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
          branchMenuItemId: 'bmi-override',
          quantity: 1,
          offering: {
            branchMenuItemId: 'bmi-override',
            menuItemId: 'mi-2',
            organizationId: 'org-1',
            branchId: 'branch-1',
            basePriceInToman: 250_000,
            priceOverrideInToman: 220_000,
            isOrderable: true,
            unavailableReason: null,
          },
        },
      ],
    });

    // Line 1: 2 * 100,000 = 200,000 (BASE_PRICE)
    // Line 2: 1 * 220,000 = 220,000 (BRANCH_OVERRIDE)
    // Subtotal: 420,000
    // Charges: 10,005 (taxable) + 30,000 (non-taxable) = 40,005
    // Taxable amount: 420,000 + 10,005 = 430,005
    // Tax: 430,005 * 900 / 10,000 = 38,700.45 -> HALF_UP = 38,700
    // Final total: 420,000 + 40,005 + 38,700 = 498,705
    expect(quote.lines[0].resolvedPrice?.source).toBe(PRICE_SOURCE.BASE_PRICE);
    expect(quote.lines[1].resolvedPrice?.source).toBe(
      PRICE_SOURCE.BRANCH_OVERRIDE,
    );
    expect(quote.breakdown.itemsSubtotal.amountInToman).toBe(420_000);
    expect(quote.breakdown.chargesTotal.amountInToman).toBe(40_005);
    expect(quote.breakdown.taxSummary.taxableAmount.amountInToman).toBe(
      430_005,
    );
    expect(quote.breakdown.taxSummary.taxAmount.amountInToman).toBe(38_700);
    expect(quote.breakdown.finalTotal.amountInToman).toBe(498_705);
  });

  it('handles mixed orderable, unavailable, and missing items in CART_PREVIEW mode', () => {
    const quote = service.calculateQuote({
      organizationId: 'org-1',
      branchId: 'branch-1',
      purpose: QUOTE_PURPOSE.CART_PREVIEW,
      allowNonOrderableItems: true,
      branchPolicy: null,
      now,
      lines: [
        {
          branchMenuItemId: 'bmi-ok',
          quantity: 2,
          offering: {
            branchMenuItemId: 'bmi-ok',
            menuItemId: 'mi-1',
            organizationId: 'org-1',
            branchId: 'branch-1',
            basePriceInToman: 150_000,
            priceOverrideInToman: null,
            isOrderable: true,
            unavailableReason: null,
          },
        },
        {
          branchMenuItemId: 'bmi-unavail',
          quantity: 3,
          offering: {
            branchMenuItemId: 'bmi-unavail',
            menuItemId: 'mi-2',
            organizationId: 'org-1',
            branchId: 'branch-1',
            basePriceInToman: 100_000,
            priceOverrideInToman: null,
            isOrderable: false,
            unavailableReason: 'ITEM_UNAVAILABLE',
          },
        },
        {
          branchMenuItemId: 'bmi-missing',
          quantity: 1,
          offering: null,
        },
      ],
    });

    expect(quote.breakdown.itemsSubtotal.amountInToman).toBe(300_000);
    expect(quote.breakdown.orderableItemsCount).toBe(1);
    expect(quote.breakdown.unavailableItemsCount).toBe(2);
    expect(quote.breakdown.totalQuantity).toBe(6);
    expect(quote.lines[1].lineTotal?.amountInToman).toBe(300_000);
    expect(quote.lines[1].includedInSubtotal).toBe(false);
    expect(quote.lines[2].lineTotal).toBeNull();
    expect(quote.lines[2].unavailableReason).toBe('OFFERING_NOT_FOUND');
  });

  it('rejects missing, unavailable, duplicate, or cross-branch offerings in strict mode', () => {
    expect(() =>
      service.calculateQuote({
        organizationId: 'org-1',
        branchId: 'branch-1',
        purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
        allowNonOrderableItems: false,
        branchPolicy: null,
        now,
        lines: [{ branchMenuItemId: 'bmi-missing', quantity: 1, offering: null }],
      }),
    ).toThrow(PricingOfferingNotFoundError);

    expect(() =>
      service.calculateQuote({
        organizationId: 'org-1',
        branchId: 'branch-1',
        purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
        allowNonOrderableItems: false,
        branchPolicy: null,
        now,
        lines: [
          {
            branchMenuItemId: 'bmi-unavail',
            quantity: 1,
            offering: {
              branchMenuItemId: 'bmi-unavail',
              menuItemId: 'mi-1',
              organizationId: 'org-1',
              branchId: 'branch-1',
              basePriceInToman: 100_000,
              priceOverrideInToman: null,
              isOrderable: false,
              unavailableReason: 'ITEM_UNAVAILABLE',
            },
          },
        ],
      }),
    ).toThrow(PricingOfferingNotOrderableError);

    expect(() =>
      service.calculateQuote({
        organizationId: 'org-1',
        branchId: 'branch-1',
        purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
        allowNonOrderableItems: false,
        branchPolicy: null,
        now,
        lines: [
          {
            branchMenuItemId: 'bmi-other-branch',
            quantity: 1,
            offering: {
              branchMenuItemId: 'bmi-other-branch',
              menuItemId: 'mi-1',
              organizationId: 'org-1',
              branchId: 'branch-2',
              basePriceInToman: 100_000,
              priceOverrideInToman: null,
              isOrderable: true,
              unavailableReason: null,
            },
          },
        ],
      }),
    ).toThrow(PricingBranchMismatchError);

    expect(() =>
      service.calculateQuote({
        organizationId: 'org-1',
        branchId: 'branch-1',
        purpose: QUOTE_PURPOSE.CART_PREVIEW,
        allowNonOrderableItems: true,
        branchPolicy: null,
        now,
        lines: [
          { branchMenuItemId: 'bmi-1', quantity: 1, offering: null },
          { branchMenuItemId: 'bmi-1', quantity: 2, offering: null },
        ],
      }),
    ).toThrow(InvalidPricingDataError);
  });
});
