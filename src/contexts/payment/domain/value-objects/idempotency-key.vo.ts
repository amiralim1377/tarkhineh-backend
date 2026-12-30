import { InvalidPaymentDataError } from '../errors/payment-domain.errors.js';
import { PAYMENT_ERROR_CODE } from '../errors/payment-error-code.js';

const IDEMPOTENCY_KEY_PATTERN = /^[\x21-\x7E]{1,128}$/;

export class IdempotencyKey {
  private constructor(private readonly _value: string) {}

  static create(raw: string): IdempotencyKey {
    if (typeof raw !== 'string') {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.IDEMPOTENCY_KEY_INVALID,
        'Idempotency key must be a string.',
      );
    }

    const trimmed = raw.trim();
    if (!IDEMPOTENCY_KEY_PATTERN.test(trimmed)) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.IDEMPOTENCY_KEY_INVALID,
        'Idempotency key must be 1 to 128 visible non-whitespace ASCII characters.',
      );
    }

    return new IdempotencyKey(trimmed);
  }

  get value(): string {
    return this._value;
  }

  equals(other: IdempotencyKey): boolean {
    return other instanceof IdempotencyKey && this._value === other._value;
  }
}
