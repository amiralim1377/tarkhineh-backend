import { InvalidPaymentDataError } from '../errors/payment-domain.errors.js';
import { PAYMENT_ERROR_CODE } from '../errors/payment-error-code.js';

const SECRET_REF_PATTERN = /^[A-Z][A-Z0-9_]{2,63}$/;

/**
 * Logical credential reference stored on MerchantAccount metadata.
 *
 * Strictly validated as an uppercase allowlist token so database values can
 * never target arbitrary process environment variables (such as DATABASE_URL
 * or JWT_ACCESS_SECRET). Infrastructure maps this token under a fixed prefix.
 */
export class CredentialSecretRef {
  private constructor(private readonly _value: string) {}

  static create(raw: string): CredentialSecretRef {
    if (typeof raw !== 'string') {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.CREDENTIAL_SECRET_REF_INVALID,
        'Credential secret reference must be a string.',
      );
    }

    const normalized = raw.trim();
    if (!SECRET_REF_PATTERN.test(normalized)) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.CREDENTIAL_SECRET_REF_INVALID,
        'Credential secret reference must match /^[A-Z][A-Z0-9_]{2,63}$/.',
      );
    }

    return new CredentialSecretRef(normalized);
  }

  get value(): string {
    return this._value;
  }

  equals(other: CredentialSecretRef): boolean {
    return other instanceof CredentialSecretRef && this._value === other._value;
  }
}
