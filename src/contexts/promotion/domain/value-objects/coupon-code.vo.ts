import { InvalidCouponDataError } from '../errors/invalid-coupon-data.error.js';
import { PROMOTION_ERROR_CODE } from '../errors/promotion-error-code.js';

const COUPON_CODE_PATTERN = /^[A-Z0-9_-]{3,32}$/;

export class CouponCode {
  private constructor(private readonly _value: string) {}

  static normalize(rawCode: string): string {
    if (typeof rawCode !== 'string') {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.COUPON_CODE_INVALID,
        'Coupon code must be a string.',
      );
    }

    return rawCode.trim().toUpperCase();
  }

  static create(rawCode: string): CouponCode {
    const normalized = this.normalize(rawCode);

    if (!COUPON_CODE_PATTERN.test(normalized)) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.COUPON_CODE_INVALID,
        'Coupon code must be 3-32 characters containing only A-Z, 0-9, underscore, or hyphen.',
      );
    }

    return new CouponCode(normalized);
  }

  get value(): string {
    return this._value;
  }

  equals(other: CouponCode): boolean {
    return other instanceof CouponCode && this._value === other._value;
  }
}
