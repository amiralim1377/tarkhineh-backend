import { InvalidPricingDataError } from '../errors/invalid-pricing-data.error.js';
import { PRICING_ERROR_CODE } from '../errors/pricing-error-code.js';

export class PricingQuantity {
  private constructor(private readonly _value: number) {}

  static create(value: number): PricingQuantity {
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.QUANTITY_INVALID,
        'Pricing quantity must be a positive safe integer.',
      );
    }

    return new PricingQuantity(value);
  }

  get value(): number {
    return this._value;
  }

  equals(other: PricingQuantity): boolean {
    return other instanceof PricingQuantity && this._value === other._value;
  }
}
