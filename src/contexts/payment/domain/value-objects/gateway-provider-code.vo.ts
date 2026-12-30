import { InvalidPaymentDataError } from '../errors/payment-domain.errors.js';
import { PAYMENT_ERROR_CODE } from '../errors/payment-error-code.js';

const PROVIDER_CODE_PATTERN = /^[A-Z][A-Z0-9_]{1,31}$/;

export class GatewayProviderCode {
  static readonly FAKE = GatewayProviderCode.create('FAKE');

  private constructor(private readonly _value: string) {}

  static create(raw: string): GatewayProviderCode {
    if (typeof raw !== 'string') {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.PROVIDER_CODE_INVALID,
        'Gateway provider code must be a string.',
      );
    }

    const normalized = raw.trim().toUpperCase();
    if (!PROVIDER_CODE_PATTERN.test(normalized)) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.PROVIDER_CODE_INVALID,
        'Gateway provider code must match /^[A-Z][A-Z0-9_]{1,31}$/.',
      );
    }

    return new GatewayProviderCode(normalized);
  }

  get value(): string {
    return this._value;
  }

  equals(other: GatewayProviderCode): boolean {
    return other instanceof GatewayProviderCode && this._value === other._value;
  }

  toString(): string {
    return this._value;
  }
}
