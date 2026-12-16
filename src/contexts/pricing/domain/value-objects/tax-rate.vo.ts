import { InvalidPricingDataError } from '../errors/invalid-pricing-data.error.js';
import { PRICING_ERROR_CODE } from '../errors/pricing-error-code.js';
import { RoundingPolicy } from '../policies/rounding.policy.js';
import type { RoundingMode } from '../types/rounding-mode.type.js';
import { Money } from './money.vo.js';

export const BASIS_POINTS_SCALE = 10_000;
const BASIS_POINTS_SCALE_BIGINT = 10_000n;

export class TaxRate {
  private constructor(private readonly _basisPoints: number) {}

  static zero(): TaxRate {
    return new TaxRate(0);
  }

  static fromBasisPoints(basisPoints: number): TaxRate {
    if (
      !Number.isSafeInteger(basisPoints) ||
      basisPoints < 0 ||
      basisPoints > BASIS_POINTS_SCALE
    ) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.TAX_RATE_INVALID,
        'Tax rate in basis points must be an integer between 0 and 10000.',
      );
    }

    return new TaxRate(basisPoints);
  }

  get basisPoints(): number {
    return this._basisPoints;
  }

  isZero(): boolean {
    return this._basisPoints === 0;
  }

  calculateTaxAmount(taxableAmount: Money, roundingMode: RoundingMode): Money {
    RoundingPolicy.assertValidMode(roundingMode);

    if (this._basisPoints === 0 || taxableAmount.isZero()) {
      return Money.zero(taxableAmount.currency);
    }

    const numerator =
      BigInt(taxableAmount.amountInToman) * BigInt(this._basisPoints);

    return RoundingPolicy.roundNonNegativeDivision(
      numerator,
      BASIS_POINTS_SCALE_BIGINT,
      roundingMode,
    );
  }

  equals(other: TaxRate): boolean {
    return (
      other instanceof TaxRate && this._basisPoints === other._basisPoints
    );
  }
}
