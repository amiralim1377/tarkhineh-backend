import { describe, expect, it } from 'vitest';
import { InvalidPricingDataError } from '../errors/invalid-pricing-data.error.js';
import { ROUNDING_MODE } from '../types/rounding-mode.type.js';
import { RoundingPolicy } from './rounding.policy.js';

describe('RoundingPolicy', () => {
  it('returns exact quotient when remainder is zero across all modes', () => {
    for (const mode of Object.values(ROUNDING_MODE)) {
      expect(
        RoundingPolicy.roundNonNegativeDivision(100n, 4n, mode).amountInToman,
      ).toBe(25);
    }
  });

  it('applies FLOOR, CEIL, HALF_UP, and HALF_EVEN on ties and non-ties', () => {
    // 5 / 2 = 2.5 (tie, even quotient = 2)
    expect(
      RoundingPolicy.roundNonNegativeDivision(5n, 2n, ROUNDING_MODE.FLOOR)
        .amountInToman,
    ).toBe(2);
    expect(
      RoundingPolicy.roundNonNegativeDivision(5n, 2n, ROUNDING_MODE.CEIL)
        .amountInToman,
    ).toBe(3);
    expect(
      RoundingPolicy.roundNonNegativeDivision(5n, 2n, ROUNDING_MODE.HALF_UP)
        .amountInToman,
    ).toBe(3);
    expect(
      RoundingPolicy.roundNonNegativeDivision(5n, 2n, ROUNDING_MODE.HALF_EVEN)
        .amountInToman,
    ).toBe(2);

    // 7 / 2 = 3.5 (tie, odd quotient = 3 -> rounds up to 4 under HALF_EVEN)
    expect(
      RoundingPolicy.roundNonNegativeDivision(7n, 2n, ROUNDING_MODE.HALF_EVEN)
        .amountInToman,
    ).toBe(4);

    // Non-tie: 1005 * 900 / 10000 = 90.45 -> 90 under HALF_UP, 91 under CEIL
    expect(
      RoundingPolicy.roundNonNegativeDivision(
        1005n * 900n,
        10_000n,
        ROUNDING_MODE.HALF_UP,
      ).amountInToman,
    ).toBe(90);
    expect(
      RoundingPolicy.roundNonNegativeDivision(
        1005n * 900n,
        10_000n,
        ROUNDING_MODE.CEIL,
      ).amountInToman,
    ).toBe(91);
  });

  it('rejects negative numerators, non-positive divisors, and invalid rounding modes', () => {
    expect(() =>
      RoundingPolicy.roundNonNegativeDivision(-1n, 2n, ROUNDING_MODE.HALF_UP),
    ).toThrow(InvalidPricingDataError);

    expect(() =>
      RoundingPolicy.roundNonNegativeDivision(10n, 0n, ROUNDING_MODE.HALF_UP),
    ).toThrow(InvalidPricingDataError);

    expect(() =>
      RoundingPolicy.roundNonNegativeDivision(
        10n,
        2n,
        'UNKNOWN' as typeof ROUNDING_MODE.HALF_UP,
      ),
    ).toThrow(InvalidPricingDataError);
  });
});
