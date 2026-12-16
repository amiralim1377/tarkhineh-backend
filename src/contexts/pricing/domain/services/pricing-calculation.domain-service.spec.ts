import { describe, expect, it } from 'vitest';
import { BranchPricingPolicy } from '../entities/branch-pricing-policy.entity.js';
import { InvalidPricingDataError } from '../errors/invalid-pricing-data.error.js';
import { PricingBranchMismatchError } from '../errors/pricing-branch-mismatch.error.js';
import { PRICING_ERROR_CODE } from '../errors/pricing-error-code.js';
import { PricingOfferingMismatchError } from '../errors/pricing-offering-mismatch.error.js';
import { PricingOfferingNotFoundError } from '../errors/pricing-offering-not-found.error.js';
import { PricingOfferingNotOrderableError } from '../errors/pricing-offering-not-orderable.error.js';
import { CHARGE_APPLICABILITY } from '../types/charge-applicability.type.js';
import { CHARGE_TYPE } from '../types/charge-type.type.js';
import { FULFILLMENT_TYPE } from '../types/fulfillment-type.type.js';
import { PRICE_QUOTE_STATUS } from '../types/price-quote-status.type.js';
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

  it('rejects mismatched requested and resolved branchMenuItemId in both strict and preview modes', () => {
    for (const allowNonOrderableItems of [false, true]) {
      let err: unknown;
      try {
        service.calculateQuote({
          organizationId: 'org-1',
          branchId: 'branch-1',
          purpose: allowNonOrderableItems
            ? QUOTE_PURPOSE.CART_PREVIEW
            : QUOTE_PURPOSE.MANUAL_QUOTE,
          allowNonOrderableItems,
          branchPolicy: null,
          now,
          lines: [
            {
              branchMenuItemId: 'bmi-requested',
              quantity: 1,
              offering: {
                branchMenuItemId: 'bmi-different',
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
      } catch (error) {
        err = error;
      }

      expect(err).toBeInstanceOf(PricingOfferingMismatchError);
      expect((err as PricingOfferingMismatchError).code).toBe(
        PRICING_ERROR_CODE.OFFERING_MISMATCH,
      );
    }
  });

  it('requires configured policy when status is ISSUED but allows explicitly configured zero-tax policies', () => {
    let err: unknown;
    try {
      service.calculateQuote({
        organizationId: 'org-1',
        branchId: 'branch-1',
        purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
        allowNonOrderableItems: false,
        branchPolicy: null,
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
    } catch (error) {
      err = error;
    }

    expect(err).toBeInstanceOf(InvalidPricingDataError);
    expect((err as InvalidPricingDataError).code).toBe(
      PRICING_ERROR_CODE.POLICY_NOT_CONFIGURED,
    );

    const explicitZeroPolicy = BranchPricingPolicy.create({
      organizationId: 'org-1',
      branchId: 'branch-1',
      taxRateBps: 0,
      taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
      roundingMode: ROUNDING_MODE.HALF_UP,
      chargeRules: [],
      now,
    });

    const issuedQuote = service.calculateQuote({
      organizationId: 'org-1',
      branchId: 'branch-1',
      purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
      fulfillmentType: FULFILLMENT_TYPE.PICKUP,
      allowNonOrderableItems: false,
      branchPolicy: explicitZeroPolicy,
      status: PRICE_QUOTE_STATUS.ISSUED,
      now,
      lines: [
        {
          branchMenuItemId: ' bmi-1 ',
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

    expect(issuedQuote.isPolicyConfigured).toBe(true);
    expect(issuedQuote.status).toBe(PRICE_QUOTE_STATUS.ISSUED);
    expect(issuedQuote.breakdown.finalTotal.amountInToman).toBe(100_000);
  });

  it('rejects cross-organization offerings and filters fulfillment-conditional charges accurately', () => {
    const policy = BranchPricingPolicy.create({
      organizationId: 'org-1',
      branchId: 'branch-1',
      taxRateBps: 900,
      taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
      roundingMode: ROUNDING_MODE.HALF_UP,
      chargeRules: [
        {
          code: 'PACKAGING',
          type: CHARGE_TYPE.PACKAGING,
          label: 'Packaging',
          amountInToman: 5_000,
          applicability: CHARGE_APPLICABILITY.ALWAYS,
          taxable: false,
          isEnabled: true,
        },
        {
          code: 'DELIVERY',
          type: CHARGE_TYPE.DELIVERY,
          label: 'Delivery',
          amountInToman: 25_000,
          applicability: CHARGE_APPLICABILITY.DELIVERY_ONLY,
          taxable: false,
          isEnabled: true,
        },
        {
          code: 'DINE_IN_SVC',
          type: CHARGE_TYPE.SERVICE,
          label: 'Table Service',
          amountInToman: 15_000,
          applicability: CHARGE_APPLICABILITY.DINE_IN_ONLY,
          taxable: false,
          isEnabled: true,
        },
      ],
      now,
    });

    expect(() =>
      service.calculateQuote({
        organizationId: 'org-1',
        branchId: 'branch-1',
        purpose: QUOTE_PURPOSE.MANUAL_QUOTE,
        allowNonOrderableItems: false,
        branchPolicy: policy,
        now,
        lines: [
          {
            branchMenuItemId: 'bmi-cross-org',
            quantity: 1,
            offering: {
              branchMenuItemId: 'bmi-cross-org',
              menuItemId: 'mi-1',
              organizationId: 'org-2',
              branchId: 'branch-1',
              basePriceInToman: 100_000,
              priceOverrideInToman: null,
              isOrderable: true,
              unavailableReason: null,
            },
          },
        ],
      }),
    ).toThrow(InvalidPricingDataError);

    const unspecifiedQuote = service.calculateQuote({
      organizationId: 'org-1',
      branchId: 'branch-1',
      purpose: QUOTE_PURPOSE.CART_PREVIEW,
      fulfillmentType: FULFILLMENT_TYPE.UNSPECIFIED,
      allowNonOrderableItems: true,
      branchPolicy: policy,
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
    expect(unspecifiedQuote.breakdown.charges.map((c) => c.code)).toEqual([
      'PACKAGING',
    ]);

    const dineInQuote = service.calculateQuote({
      organizationId: 'org-1',
      branchId: 'branch-1',
      purpose: QUOTE_PURPOSE.MANUAL_QUOTE,
      fulfillmentType: FULFILLMENT_TYPE.DINE_IN,
      allowNonOrderableItems: false,
      branchPolicy: policy,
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
    expect(dineInQuote.breakdown.charges.map((c) => c.code)).toEqual([
      'PACKAGING',
      'DINE_IN_SVC',
    ]);
  });
});
