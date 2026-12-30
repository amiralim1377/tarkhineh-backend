import {
  InvalidPaymentDataError,
  PaymentCalculationOverflowError,
} from '../errors/payment-domain.errors.js';
import { PAYMENT_ERROR_CODE } from '../errors/payment-error-code.js';
import {
  PAYMENT_CURRENCY,
  type PaymentCurrency,
} from '../types/payment.types.js';

const MAX_SAFE_TOMAN_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);

export class PaymentMoney {
  private constructor(
    private readonly _amountInToman: number,
    private readonly _currency: PaymentCurrency,
  ) {}

  static zero(currency: PaymentCurrency = PAYMENT_CURRENCY.TOMAN): PaymentMoney {
    return PaymentMoney.fromToman(0, currency);
  }

  static fromToman(
    amountInToman: number,
    currency: PaymentCurrency = PAYMENT_CURRENCY.TOMAN,
  ): PaymentMoney {
    if (currency !== PAYMENT_CURRENCY.TOMAN) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.CURRENCY_INVALID,
        `Unsupported payment currency "${String(currency)}".`,
      );
    }

    if (
      typeof amountInToman !== 'number' ||
      !Number.isInteger(amountInToman) ||
      amountInToman < 0
    ) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.MONEY_INVALID,
        'Payment monetary amount must be a non-negative integer in Toman.',
      );
    }

    if (!Number.isSafeInteger(amountInToman)) {
      throw new PaymentCalculationOverflowError('amountInToman');
    }

    return new PaymentMoney(amountInToman, currency);
  }

  static fromPositiveToman(
    amountInToman: number,
    currency: PaymentCurrency = PAYMENT_CURRENCY.TOMAN,
  ): PaymentMoney {
    const money = PaymentMoney.fromToman(amountInToman, currency);
    if (money._amountInToman <= 0) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.MONEY_INVALID,
        'Payment monetary amount must be a positive integer in Toman.',
      );
    }

    return money;
  }

  static fromBigIntToman(
    amountInToman: bigint,
    fieldName: string,
    currency: PaymentCurrency = PAYMENT_CURRENCY.TOMAN,
  ): PaymentMoney {
    if (currency !== PAYMENT_CURRENCY.TOMAN) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.CURRENCY_INVALID,
        `Unsupported payment currency "${String(currency)}".`,
      );
    }

    if (amountInToman < 0n) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.MONEY_INVALID,
        `Payment monetary field "${fieldName}" cannot be negative.`,
      );
    }

    if (amountInToman > MAX_SAFE_TOMAN_BIGINT) {
      throw new PaymentCalculationOverflowError(fieldName);
    }

    return new PaymentMoney(Number(amountInToman), currency);
  }

  static sum(
    amounts: readonly PaymentMoney[],
    fieldName: string,
    currency: PaymentCurrency = PAYMENT_CURRENCY.TOMAN,
  ): PaymentMoney {
    let total = 0n;
    for (const amount of amounts) {
      if (!(amount instanceof PaymentMoney)) {
        throw new InvalidPaymentDataError(
          PAYMENT_ERROR_CODE.MONEY_INVALID,
          `Summed entry for "${fieldName}" must be a PaymentMoney instance.`,
        );
      }

      if (amount._currency !== currency) {
        throw new InvalidPaymentDataError(
          PAYMENT_ERROR_CODE.CURRENCY_INVALID,
          `Currency mismatch while summing "${fieldName}".`,
        );
      }

      total += amount.toBigInt();
      if (total > MAX_SAFE_TOMAN_BIGINT) {
        throw new PaymentCalculationOverflowError(fieldName);
      }
    }

    return new PaymentMoney(Number(total), currency);
  }

  get amountInToman(): number {
    return this._amountInToman;
  }

  get currency(): PaymentCurrency {
    return this._currency;
  }

  isZero(): boolean {
    return this._amountInToman === 0;
  }

  isPositive(): boolean {
    return this._amountInToman > 0;
  }

  toBigInt(): bigint {
    return BigInt(this._amountInToman);
  }

  add(other: PaymentMoney, fieldName = 'add'): PaymentMoney {
    this.assertSameCurrency(other);
    const total = this.toBigInt() + other.toBigInt();
    if (total > MAX_SAFE_TOMAN_BIGINT) {
      throw new PaymentCalculationOverflowError(fieldName);
    }

    return new PaymentMoney(Number(total), this._currency);
  }

  subtract(other: PaymentMoney): PaymentMoney {
    this.assertSameCurrency(other);
    if (other._amountInToman > this._amountInToman) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.MONEY_INVALID,
        'Payment monetary subtraction cannot produce a negative amount.',
      );
    }

    return new PaymentMoney(
      this._amountInToman - other._amountInToman,
      this._currency,
    );
  }

  isGreaterThan(other: PaymentMoney): boolean {
    this.assertSameCurrency(other);
    return this._amountInToman > other._amountInToman;
  }

  isLessThan(other: PaymentMoney): boolean {
    this.assertSameCurrency(other);
    return this._amountInToman < other._amountInToman;
  }

  equals(other: PaymentMoney): boolean {
    return (
      other instanceof PaymentMoney &&
      this._amountInToman === other._amountInToman &&
      this._currency === other._currency
    );
  }

  private assertSameCurrency(other: PaymentMoney): void {
    if (!(other instanceof PaymentMoney)) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.MONEY_INVALID,
        'Operand must be a PaymentMoney instance.',
      );
    }

    if (this._currency !== other._currency) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.CURRENCY_INVALID,
        `Currency mismatch: expected "${String(this._currency)}", received "${String(other._currency)}".`,
      );
    }
  }
}
