import { InvalidOrderDataError } from '../errors/invalid-order-data.error.js';
import { OrderCalculationOverflowError } from '../errors/order-calculation-overflow.error.js';
import { ORDER_ERROR_CODE } from '../errors/order-error-code.js';
import {
  ORDER_CURRENCY,
  type OrderCurrency,
} from '../types/order-pricing-snapshot.type.js';

const MAX_SAFE_TOMAN_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);

export class OrderMoney {
  private constructor(
    private readonly _amountInToman: number,
    private readonly _currency: OrderCurrency,
  ) {}

  static zero(currency: OrderCurrency = ORDER_CURRENCY.TOMAN): OrderMoney {
    return OrderMoney.fromToman(0, currency);
  }

  static fromToman(
    amountInToman: number,
    currency: OrderCurrency = ORDER_CURRENCY.TOMAN,
  ): OrderMoney {
    if (currency !== ORDER_CURRENCY.TOMAN) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.MONEY_INVALID,
        `Unsupported order currency "${String(currency)}".`,
      );
    }

    if (
      typeof amountInToman !== 'number' ||
      !Number.isInteger(amountInToman) ||
      amountInToman < 0
    ) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.MONEY_INVALID,
        'Order monetary amount must be a non-negative integer.',
      );
    }

    if (!Number.isSafeInteger(amountInToman)) {
      throw new OrderCalculationOverflowError('amountInToman');
    }

    return new OrderMoney(amountInToman, currency);
  }

  static fromBigIntToman(
    amountInToman: bigint,
    fieldName: string,
    currency: OrderCurrency = ORDER_CURRENCY.TOMAN,
  ): OrderMoney {
    if (currency !== ORDER_CURRENCY.TOMAN) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.MONEY_INVALID,
        `Unsupported order currency "${String(currency)}".`,
      );
    }

    if (amountInToman < 0n) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.MONEY_INVALID,
        `Order monetary field "${fieldName}" cannot be negative.`,
      );
    }

    if (amountInToman > MAX_SAFE_TOMAN_BIGINT) {
      throw new OrderCalculationOverflowError(fieldName);
    }

    return new OrderMoney(Number(amountInToman), currency);
  }

  static sumBigInt(
    amounts: readonly OrderMoney[],
    fieldName: string,
    currency: OrderCurrency = ORDER_CURRENCY.TOMAN,
  ): bigint {
    let total = 0n;
    for (const item of amounts) {
      if (item.currency !== currency) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.MONEY_INVALID,
          `Mismatched currency "${String(item.currency)}" for "${fieldName}".`,
        );
      }
      total += item.toBigInt();
      if (total > MAX_SAFE_TOMAN_BIGINT) {
        throw new OrderCalculationOverflowError(fieldName);
      }
    }
    return total;
  }

  get amountInToman(): number {
    return this._amountInToman;
  }

  get currency(): OrderCurrency {
    return this._currency;
  }

  toBigInt(): bigint {
    return BigInt(this._amountInToman);
  }

  equals(other: OrderMoney): boolean {
    return (
      other instanceof OrderMoney &&
      this._amountInToman === other._amountInToman &&
      this._currency === other._currency
    );
  }
}
