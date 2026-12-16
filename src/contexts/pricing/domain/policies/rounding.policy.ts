import { InvalidPricingDataError } from '../errors/invalid-pricing-data.error.js';
import { PRICING_ERROR_CODE } from '../errors/pricing-error-code.js';
import { ROUNDING_MODE, type RoundingMode } from '../types/rounding-mode.type.js';
import { Money } from '../value-objects/money.vo.js';

/**
 * Centralizes integer monetary rounding for all Pricing calculations using exact BigInt arithmetic.
 */
export class RoundingPolicy {
  static assertValidMode(mode: RoundingMode): void {
    if (!Object.values(ROUNDING_MODE).includes(mode)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.ROUNDING_MODE_INVALID,
        `Unsupported rounding mode "${String(mode)}".`,
      );
    }
  }

  static roundNonNegativeDivision(
    numerator: bigint,
    denominator: bigint,
    mode: RoundingMode,
  ): Money {
    this.assertValidMode(mode);

    if (numerator < 0n) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.MONEY_NEGATIVE_RESULT,
        'Cannot round a negative monetary numerator.',
      );
    }

    if (denominator <= 0n) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.ROUNDING_DIVISOR_INVALID,
        'Rounding divisor must be positive.',
      );
    }

    const quotient = numerator / denominator;
    const remainder = numerator % denominator;

    if (remainder === 0n) {
      return Money.fromBigIntToman(quotient, 'roundDivision');
    }

    let roundedQuotient: bigint;

    switch (mode) {
      case ROUNDING_MODE.FLOOR:
        roundedQuotient = quotient;
        break;

      case ROUNDING_MODE.CEIL:
        roundedQuotient = quotient + 1n;
        break;

      case ROUNDING_MODE.HALF_UP: {
        const doubledRemainder = remainder * 2n;
        roundedQuotient =
          doubledRemainder >= denominator ? quotient + 1n : quotient;
        break;
      }

      case ROUNDING_MODE.HALF_EVEN: {
        const doubledRemainder = remainder * 2n;
        if (doubledRemainder > denominator) {
          roundedQuotient = quotient + 1n;
        } else if (doubledRemainder < denominator) {
          roundedQuotient = quotient;
        } else {
          roundedQuotient = quotient % 2n === 0n ? quotient : quotient + 1n;
        }
        break;
      }
    }

    return Money.fromBigIntToman(roundedQuotient, 'roundDivision');
  }
}
