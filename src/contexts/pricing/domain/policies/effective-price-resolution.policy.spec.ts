import { describe, expect, it } from 'vitest';
import { InvalidPricingDataError } from '../errors/invalid-pricing-data.error.js';
import { PRICE_SOURCE } from '../types/price-source.type.js';
import { EffectivePriceResolutionPolicy } from './effective-price-resolution.policy.js';

describe('EffectivePriceResolutionPolicy', () => {
  it('uses base price when branch override is null', () => {
    const resolved = EffectivePriceResolutionPolicy.resolve({
      basePriceInToman: 300_000,
      priceOverrideInToman: null,
    });

    expect(resolved.basePrice.amountInToman).toBe(300_000);
    expect(resolved.branchOverridePrice).toBeNull();
    expect(resolved.effectivePrice.amountInToman).toBe(300_000);
    expect(resolved.source).toBe(PRICE_SOURCE.BASE_PRICE);
  });

  it('prioritizes branch override when present', () => {
    const resolved = EffectivePriceResolutionPolicy.resolve({
      basePriceInToman: 300_000,
      priceOverrideInToman: 340_000,
    });

    expect(resolved.basePrice.amountInToman).toBe(300_000);
    expect(resolved.branchOverridePrice?.amountInToman).toBe(340_000);
    expect(resolved.effectivePrice.amountInToman).toBe(340_000);
    expect(resolved.source).toBe(PRICE_SOURCE.BRANCH_OVERRIDE);
  });

  it('rejects invalid base or override prices', () => {
    expect(() =>
      EffectivePriceResolutionPolicy.resolve({
        basePriceInToman: 0,
        priceOverrideInToman: null,
      }),
    ).toThrow(InvalidPricingDataError);

    expect(() =>
      EffectivePriceResolutionPolicy.resolve({
        basePriceInToman: 300_000,
        priceOverrideInToman: -10,
      }),
    ).toThrow(InvalidPricingDataError);
  });
});
