import { describe, expect, it } from 'vitest';
import { InvalidPricingDataError } from '../errors/invalid-pricing-data.error.js';
import { PricingCalculationOverflowError } from '../errors/pricing-calculation-overflow.error.js';
import { PRICING_ERROR_CODE } from '../errors/pricing-error-code.js';
import { PRICING_CURRENCY } from '../types/pricing-currency.type.js';
import { Money } from './money.vo.js';

describe('Money', () => {
  it('creates zero and positive Toman amounts', () => {
    const zero = Money.zero();
    const amount = Money.fromToman(250_000);

    expect(zero.amountInToman).toBe(0);
    expect(zero.isZero()).toBe(true);
    expect(zero.currency).toBe(PRICING_CURRENCY.TOMAN);
    expect(amount.amountInToman).toBe(250_000);
    expect(amount.isZero()).toBe(false);
  });

  it('rejects negative, fractional, NaN, Infinity, and unsafe integers', () => {
    for (const invalid of [
      -1,
      -50_000,
      100.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      Number.MAX_SAFE_INTEGER + 1,
    ]) {
      expect(() => Money.fromToman(invalid)).toThrow(InvalidPricingDataError);
    }
  });

  it('performs exact addition, subtraction, multiplication, and summation', () => {
    const a = Money.fromToman(120_000);
    const b = Money.fromToman(80_000);

    expect(a.add(b).amountInToman).toBe(200_000);
    expect(a.subtract(b).amountInToman).toBe(40_000);
    expect(a.subtract(a).isZero()).toBe(true);
    expect(a.multiplyByInteger(3).amountInToman).toBe(360_000);
    expect(a.multiplyByInteger(0).isZero()).toBe(true);
    expect(Money.sum([a, b, Money.fromToman(50_000)]).amountInToman).toBe(
      250_000,
    );
  });

  it('rejects subtraction that would produce a negative amount', () => {
    const smaller = Money.fromToman(50_000);
    const larger = Money.fromToman(100_000);

    let thrown: unknown;
    try {
      smaller.subtract(larger);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(InvalidPricingDataError);
    expect((thrown as InvalidPricingDataError).code).toBe(
      PRICING_ERROR_CODE.MONEY_NEGATIVE_RESULT,
    );
  });

  it('throws PricingCalculationOverflowError when arithmetic exceeds MAX_SAFE_INTEGER', () => {
    const huge = Money.fromToman(Number.MAX_SAFE_INTEGER);

    expect(() => huge.add(Money.fromToman(1))).toThrow(
      PricingCalculationOverflowError,
    );
    expect(() => huge.multiplyByInteger(2)).toThrow(
      PricingCalculationOverflowError,
    );
    expect(() => Money.sum([huge, Money.fromToman(1)])).toThrow(
      PricingCalculationOverflowError,
    );
    expect(() =>
      Money.fromBigIntToman(BigInt(Number.MAX_SAFE_INTEGER) + 1n),
    ).toThrow(PricingCalculationOverflowError);
  });
});
