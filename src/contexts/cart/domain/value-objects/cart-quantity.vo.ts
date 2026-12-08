import {
  InvalidCartDataError,
  CART_CODE,
} from '../errors/invalid-cart-data.error.js';

export class CartQuantity {
  private readonly _value: number;

  private constructor(value: number) {
    this._value = value;
  }

  // Creates a valid cart quantity.
  static create(value: number): CartQuantity {
    this.validate(value);

    return new CartQuantity(value);
  }

  // Validates quantity invariants.
  private static validate(value: number): void {
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new InvalidCartDataError(
        CART_CODE.QUANTITY_INVALID,
        'Cart quantity must be a positive safe integer.',
      );
    }
  }

  // Returns the primitive value.
  getValue(): number {
    return this._value;
  }

  // Checks whether two quantities have the same value.
  equals(other: CartQuantity): boolean {
    return this._value === other._value;
  }

  // Returns a new quantity with the supplied amount added.
  add(other: CartQuantity): CartQuantity {
    return CartQuantity.create(this._value + other._value);
  }
}
