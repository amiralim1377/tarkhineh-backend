import { describe, expect, it } from 'vitest';
import { InvalidPricingDataError } from '../errors/invalid-pricing-data.error.js';
import { ROUNDING_MODE } from '../types/rounding-mode.type.js';
import { Money } from './money.vo.js';
import { PricingQuantity } from './pricing-quantity.vo.js';
import { TaxRate } from './tax-rate.vo.js';
import { UnitPrice } from './unit-price.vo.js';

describe('Pricing Value Objects (UnitPrice, PricingQuantity, TaxRate)', () => {
  it('validates strictly positive safe integer unit prices', () => {
    const price = UnitPrice.create(350_000);
    expect(price.amountInToman).toBe(350_000);
    expect(price.toMoney().equals(Money.fromToman(350_000))).toBe(true);

    for (const invalid of [
      0,
      -100,
      150.25,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.MAX_SAFE_INTEGER + 1,
    ]) {
      expect(() => UnitPrice.create(invalid)).toThrow(InvalidPricingDataError);
    }
  });

  it('validates strictly positive safe integer quantities', () => {
    const qty = PricingQuantity.create(4);
    expect(qty.value).toBe(4);

    for (const invalid of [
      0,
      -2,
      1.5,
      Number.NaN,
      Number.MAX_SAFE_INTEGER + 1,
    ]) {
      expect(() => PricingQuantity.create(invalid)).toThrow(
        InvalidPricingDataError,
      );
    }
  });

  it('validates tax rates in basis points (0..10000) and computes tax amounts', () => {
    expect(TaxRate.zero().isZero()).toBe(true);
    expect(TaxRate.fromBasisPoints(900).basisPoints).toBe(900);
    expect(TaxRate.fromBasisPoints(10_000).basisPoints).toBe(10_000);

    for (const invalid of [-1, 10_001, 9.5, Number.NaN]) {
      expect(() => TaxRate.fromBasisPoints(invalid)).toThrow(
        InvalidPricingDataError,
      );
    }

    const rate = TaxRate.fromBasisPoints(900); // 9%
    expect(
      rate
        .calculateTaxAmount(Money.fromToman(100_000), ROUNDING_MODE.HALF_UP)
        .amountInToman,
    ).toBe(9_000);

    // Zero tax rate returns zero regardless of amount
    expect(
      TaxRate.zero()
        .calculateTaxAmount(Money.fromToman(100_000), ROUNDING_MODE.CEIL)
        .amountInToman,
    ).toBe(0);
  });
});
