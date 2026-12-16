import { InvalidPricingDataError } from '../errors/invalid-pricing-data.error.js';
import { PricingCalculationOverflowError } from '../errors/pricing-calculation-overflow.error.js';
import { PRICING_ERROR_CODE } from '../errors/pricing-error-code.js';
import {
  PRICING_CURRENCY,
  type PricingCurrency,
} from '../types/pricing-currency.type.js';

const MAX_SAFE_TOMAN_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);

export class Money {
  private constructor(
    private readonly _amountInToman: number,
    private readonly _currency: PricingCurrency,
  ) {}

  static zero(currency: PricingCurrency = PRICING_CURRENCY.TOMAN): Money {
    this.assertValidCurrency(currency);
    return new Money(0, currency);
  }

  static fromToman(amountInToman: number): Money {
    if (!Number.isSafeInteger(amountInToman) || amountInToman < 0) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.MONEY_INVALID,
        'Monetary amount must be a non-negative safe integer in Toman.',
      );
    }

    return new Money(amountInToman, PRICING_CURRENCY.TOMAN);
  }

  static fromBigIntToman(
    amountInToman: bigint,
    operation: string = 'create',
  ): Money {
    if (amountInToman < 0n) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.MONEY_NEGATIVE_RESULT,
        'Monetary amount cannot be negative.',
      );
    }

    if (amountInToman > MAX_SAFE_TOMAN_BIGINT) {
      throw new PricingCalculationOverflowError(operation);
    }

    return new Money(Number(amountInToman), PRICING_CURRENCY.TOMAN);
  }

  static sum(
    amounts: readonly Money[],
    currency: PricingCurrency = PRICING_CURRENCY.TOMAN,
  ): Money {
    this.assertValidCurrency(currency);

    let total = 0n;

    for (const amount of amounts) {
      if (!(amount instanceof Money)) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.MONEY_INVALID,
          'Summed item must be a Money instance.',
        );
      }

      if (amount._currency !== currency) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.CURRENCY_MISMATCH,
          `Cannot sum monetary values across currencies (${String(currency)} vs ${String(amount._currency)}).`,
        );
      }

      total += BigInt(amount._amountInToman);

      if (total > MAX_SAFE_TOMAN_BIGINT) {
        throw new PricingCalculationOverflowError('sum');
      }
    }

    return new Money(Number(total), currency);
  }

  private static assertValidCurrency(currency: PricingCurrency): void {
    if (!Object.values(PRICING_CURRENCY).includes(currency)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.CURRENCY_INVALID,
        `Unsupported pricing currency "${String(currency)}".`,
      );
    }
  }

  private assertSameCurrency(other: Money): void {
    if (!(other instanceof Money)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.MONEY_INVALID,
        'Operand must be a Money instance.',
      );
    }

    if (this._currency !== other._currency) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.CURRENCY_MISMATCH,
        `Currency mismatch: expected ${String(this._currency)}, received ${String(other._currency)}.`,
      );
    }
  }

  get amountInToman(): number {
    return this._amountInToman;
  }

  get currency(): PricingCurrency {
    return this._currency;
  }

  isZero(): boolean {
    return this._amountInToman === 0;
  }

  equals(other: Money): boolean {
    return (
      other instanceof Money &&
      this._currency === other._currency &&
      this._amountInToman === other._amountInToman
    );
  }

  isGreaterThan(other: Money): boolean {
    this.assertSameCurrency(other);
    return this._amountInToman > other._amountInToman;
  }

  isGreaterThanOrEqual(other: Money): boolean {
    this.assertSameCurrency(other);
    return this._amountInToman >= other._amountInToman;
  }

  isLessThan(other: Money): boolean {
    this.assertSameCurrency(other);
    return this._amountInToman < other._amountInToman;
  }

  add(other: Money): Money {
    this.assertSameCurrency(other);

    const sum = BigInt(this._amountInToman) + BigInt(other._amountInToman);

    if (sum > MAX_SAFE_TOMAN_BIGINT) {
      throw new PricingCalculationOverflowError('add');
    }

    return new Money(Number(sum), this._currency);
  }

  subtract(other: Money): Money {
    this.assertSameCurrency(other);

    if (other._amountInToman > this._amountInToman) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.MONEY_NEGATIVE_RESULT,
        'Monetary subtraction cannot produce a negative amount.',
      );
    }

    return new Money(
      this._amountInToman - other._amountInToman,
      this._currency,
    );
  }

  multiplyByInteger(multiplier: number): Money {
    if (!Number.isSafeInteger(multiplier) || multiplier < 0) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.QUANTITY_INVALID,
        'Multiplier must be a non-negative safe integer.',
      );
    }

    const product = BigInt(this._amountInToman) * BigInt(multiplier);

    if (product > MAX_SAFE_TOMAN_BIGINT) {
      throw new PricingCalculationOverflowError('multiplyByInteger');
    }

    return new Money(Number(product), this._currency);
  }
}
