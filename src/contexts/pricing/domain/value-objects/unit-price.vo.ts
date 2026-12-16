import { InvalidPricingDataError } from '../errors/invalid-pricing-data.error.js';
import { PRICING_ERROR_CODE } from '../errors/pricing-error-code.js';
import { Money } from './money.vo.js';

export class UnitPrice {
  private constructor(private readonly _money: Money) {}

  static create(amountInToman: number): UnitPrice {
    if (!Number.isSafeInteger(amountInToman) || amountInToman <= 0) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.UNIT_PRICE_INVALID,
        'Unit price must be a positive safe integer in Toman.',
      );
    }

    return new UnitPrice(Money.fromToman(amountInToman));
  }

  get amountInToman(): number {
    return this._money.amountInToman;
  }

  toMoney(): Money {
    return this._money;
  }

  equals(other: UnitPrice): boolean {
    return other instanceof UnitPrice && this._money.equals(other._money);
  }
}
