import { describe, expect, it } from 'vitest';
import { InvalidPricingDataError } from '../errors/invalid-pricing-data.error.js';
import { PRICING_ERROR_CODE } from '../errors/pricing-error-code.js';
import { CHARGE_APPLICABILITY } from '../types/charge-applicability.type.js';
import { CHARGE_TYPE } from '../types/charge-type.type.js';
import { FULFILLMENT_TYPE } from '../types/fulfillment-type.type.js';
import { ROUNDING_MODE } from '../types/rounding-mode.type.js';
import { TAX_CALCULATION_BASIS } from '../types/tax-calculation-basis.type.js';
import { BranchPricingPolicy } from './branch-pricing-policy.entity.js';

describe('BranchPricingPolicy', () => {
  it('creates a zero-tax zero-charge default policy when unconfigured', () => {
    const policy = BranchPricingPolicy.defaultForBranch('org-1', 'branch-1');

    expect(policy.organizationId).toBe('org-1');
    expect(policy.branchId).toBe('branch-1');
    expect(policy.taxRate.basisPoints).toBe(0);
    expect(policy.chargeRules).toEqual([]);
    expect(policy.version).toBe(1);
  });

  it('rejects duplicate charge rule codes', () => {
    let thrown: unknown;
    try {
      BranchPricingPolicy.create({
        organizationId: 'org-1',
        branchId: 'branch-1',
        taxRateBps: 900,
        taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
        roundingMode: ROUNDING_MODE.HALF_UP,
        chargeRules: [
          {
            code: 'PACKAGING',
            type: CHARGE_TYPE.PACKAGING,
            label: 'Packaging A',
            amountInToman: 10_000,
            applicability: CHARGE_APPLICABILITY.ALWAYS,
            taxable: false,
            isEnabled: true,
          },
          {
            code: 'PACKAGING',
            type: CHARGE_TYPE.PACKAGING,
            label: 'Packaging B',
            amountInToman: 15_000,
            applicability: CHARGE_APPLICABILITY.ALWAYS,
            taxable: false,
            isEnabled: true,
          },
        ],
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(InvalidPricingDataError);
    expect((thrown as InvalidPricingDataError).code).toBe(
      PRICING_ERROR_CODE.DUPLICATE_CHARGE_CODE,
    );
  });

  it('filters charges by fulfillment type, enabled flag, and orderable items presence', () => {
    const policy = BranchPricingPolicy.create({
      organizationId: 'org-1',
      branchId: 'branch-1',
      taxRateBps: 900,
      taxCalculationBasis: TAX_CALCULATION_BASIS.SUBTOTAL_AND_TAXABLE_CHARGES,
      roundingMode: ROUNDING_MODE.HALF_UP,
      chargeRules: [
        {
          code: 'PACKAGING',
          type: CHARGE_TYPE.PACKAGING,
          label: 'Packaging',
          amountInToman: 10_000,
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
        {
          code: 'DISABLED_SERVICE',
          type: CHARGE_TYPE.SERVICE,
          label: 'Disabled',
          amountInToman: 5_000,
          applicability: CHARGE_APPLICABILITY.ALWAYS,
          taxable: false,
          isEnabled: false,
        },
      ],
    });

    // Delivery includes ALWAYS + DELIVERY_ONLY
    const deliveryCharges = policy.resolveApplicableCharges({
      fulfillmentType: FULFILLMENT_TYPE.DELIVERY,
      hasOrderableItems: true,
    });
    expect(deliveryCharges.map((c) => c.code)).toEqual([
      'PACKAGING',
      'DELIVERY',
    ]);

    // Pickup excludes DELIVERY_ONLY
    const pickupCharges = policy.resolveApplicableCharges({
      fulfillmentType: FULFILLMENT_TYPE.PICKUP,
      hasOrderableItems: true,
    });
    expect(pickupCharges.map((c) => c.code)).toEqual(['PACKAGING']);

    // No orderable items suppresses all charges
    expect(
      policy.resolveApplicableCharges({
        fulfillmentType: FULFILLMENT_TYPE.DELIVERY,
        hasOrderableItems: false,
      }),
    ).toEqual([]);

    // Explicit charge validation still runs even when hasOrderableItems is false
    expect(() =>
      policy.resolveApplicableCharges({
        fulfillmentType: FULFILLMENT_TYPE.DELIVERY,
        hasOrderableItems: false,
        explicitCharges: [
          {
            code: 'CUSTOM',
            type: CHARGE_TYPE.OTHER,
            label: 'Bad',
            amountInToman: -100,
            taxable: false,
          },
        ],
      }),
    ).toThrow(InvalidPricingDataError);

    // Rejects explicit charge attempting to replace an active configured rule
    let activeOverrideErr: unknown;
    try {
      policy.resolveApplicableCharges({
        fulfillmentType: FULFILLMENT_TYPE.DELIVERY,
        hasOrderableItems: true,
        explicitCharges: [
          {
            code: 'DELIVERY',
            type: CHARGE_TYPE.DELIVERY,
            label: 'Tampered Delivery',
            amountInToman: 0,
            taxable: false,
          },
        ],
      });
    } catch (error) {
      activeOverrideErr = error;
    }
    expect(activeOverrideErr).toBeInstanceOf(InvalidPricingDataError);
    expect((activeOverrideErr as InvalidPricingDataError).code).toBe(
      PRICING_ERROR_CODE.CHARGE_OVERRIDE_FORBIDDEN,
    );

    // Rejects explicit charge colliding with a configured disabled rule or rule for another fulfillment
    expect(() =>
      policy.resolveApplicableCharges({
        fulfillmentType: FULFILLMENT_TYPE.PICKUP,
        hasOrderableItems: true,
        explicitCharges: [
          {
            code: 'DELIVERY',
            type: CHARGE_TYPE.DELIVERY,
            label: 'Injected Delivery on Pickup',
            amountInToman: 1_000,
            taxable: false,
          },
        ],
      }),
    ).toThrow(InvalidPricingDataError);

    expect(() =>
      policy.resolveApplicableCharges({
        fulfillmentType: FULFILLMENT_TYPE.DELIVERY,
        hasOrderableItems: false,
        explicitCharges: [
          {
            code: 'DISABLED_SERVICE',
            type: CHARGE_TYPE.SERVICE,
            label: 'Re-enabled Disabled Rule',
            amountInToman: 500,
            taxable: false,
          },
        ],
      }),
    ).toThrow(InvalidPricingDataError);

    // Rejects explicit charge colliding even with EXPLICIT_ONLY rule code
    const explicitOnlyPolicy = BranchPricingPolicy.create({
      organizationId: 'org-1',
      branchId: 'branch-1',
      taxRateBps: 900,
      taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
      roundingMode: ROUNDING_MODE.HALF_UP,
      chargeRules: [
        {
          code: 'GIFT_WRAP',
          type: CHARGE_TYPE.PACKAGING,
          label: 'Gift Wrap',
          amountInToman: 15_000,
          applicability: CHARGE_APPLICABILITY.EXPLICIT_ONLY,
          taxable: false,
          isEnabled: true,
        },
      ],
    });
    expect(() =>
      explicitOnlyPolicy.resolveApplicableCharges({
        fulfillmentType: FULFILLMENT_TYPE.DELIVERY,
        hasOrderableItems: true,
        explicitCharges: [
          {
            code: 'GIFT_WRAP',
            type: CHARGE_TYPE.PACKAGING,
            label: 'Cheaper Gift Wrap',
            amountInToman: 0,
            taxable: false,
          },
        ],
      }),
    ).toThrow(InvalidPricingDataError);

    // Non-conflicting internal explicit charge applies cleanly alongside configured rules
    const withAdHocExplicit = policy.resolveApplicableCharges({
      fulfillmentType: FULFILLMENT_TYPE.PICKUP,
      hasOrderableItems: true,
      explicitCharges: [
        {
          code: 'EXPRESS_PREP',
          type: CHARGE_TYPE.SERVICE,
          label: 'Express Preparation',
          amountInToman: 25_000,
          taxable: false,
        },
      ],
    });
    expect(withAdHocExplicit.map((c) => c.code)).toEqual([
      'PACKAGING',
      'EXPRESS_PREP',
    ]);

    // Duplicate explicit charges are rejected
    expect(() =>
      policy.resolveApplicableCharges({
        fulfillmentType: FULFILLMENT_TYPE.DELIVERY,
        hasOrderableItems: true,
        explicitCharges: [
          {
            code: 'EXTRA_1',
            type: CHARGE_TYPE.OTHER,
            label: 'Extra 1',
            amountInToman: 25_000,
            taxable: false,
          },
          {
            code: 'EXTRA_1',
            type: CHARGE_TYPE.OTHER,
            label: 'Extra 2',
            amountInToman: 35_000,
            taxable: false,
          },
        ],
      }),
    ).toThrow(InvalidPricingDataError);
  });
});
