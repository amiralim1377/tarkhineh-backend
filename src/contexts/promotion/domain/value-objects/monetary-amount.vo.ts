import { InvalidPromotionDataError } from '../errors/invalid-promotion-data.error.js';
import { PROMOTION_ERROR_CODE } from '../errors/promotion-error-code.js';

export const PROMOTION_CURRENCY = 'TOMAN' as const;

export class MonetaryAmount {
  private constructor(private readonly _amountInToman: number) {}

  static zero(): MonetaryAmount {
    return new MonetaryAmount(0);
  }

  static fromNonNegativeToman(amountInToman: number): MonetaryAmount {
    if (!Number.isSafeInteger(amountInToman) || amountInToman < 0) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.MONETARY_AMOUNT_INVALID,
        'Monetary amount must be a non-negative safe integer in Toman.',
      );
    }

    return new MonetaryAmount(amountInToman);
  }

  static fromPositiveToman(amountInToman: number): MonetaryAmount {
    if (!Number.isSafeInteger(amountInToman) || amountInToman <= 0) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.MONETARY_AMOUNT_INVALID,
        'Monetary amount must be a positive safe integer in Toman.',
      );
    }

    return new MonetaryAmount(amountInToman);
  }

  get amountInToman(): number {
    return this._amountInToman;
  }

  equals(other: MonetaryAmount): boolean {
    return (
      other instanceof MonetaryAmount &&
      this._amountInToman === other._amountInToman
    );
  }
}
