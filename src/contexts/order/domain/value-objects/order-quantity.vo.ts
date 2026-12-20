import { InvalidOrderDataError } from '../errors/invalid-order-data.error.js';
import { ORDER_ERROR_CODE } from '../errors/order-error-code.js';

export class OrderQuantity {
  private constructor(private readonly _value: number) {}

  static create(value: number): OrderQuantity {
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.QUANTITY_INVALID,
        'Order item quantity must be a positive safe integer.',
      );
    }

    return new OrderQuantity(value);
  }

  get value(): number {
    return this._value;
  }

  equals(other: OrderQuantity): boolean {
    return other instanceof OrderQuantity && this._value === other._value;
  }
}
