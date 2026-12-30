import { InvalidPaymentDataError } from '../errors/payment-domain.errors.js';
import { PAYMENT_ERROR_CODE } from '../errors/payment-error-code.js';
import { assertValidPaymentTimestamp } from './payment-validation.helper.js';

export class PaymentDeadline {
  private constructor(private readonly _expiresAt: Date) {}

  static create(expiresAt: Date, createdAt?: Date): PaymentDeadline {
    const validatedExpiry = assertValidPaymentTimestamp(expiresAt, 'expiresAt');
    if (createdAt !== undefined) {
      const validatedCreated = assertValidPaymentTimestamp(
        createdAt,
        'createdAt',
      );
      if (validatedExpiry.getTime() <= validatedCreated.getTime()) {
        throw new InvalidPaymentDataError(
          PAYMENT_ERROR_CODE.DEADLINE_INVALID,
          'Payment expiresAt must be strictly after createdAt.',
        );
      }
    }

    return new PaymentDeadline(validatedExpiry);
  }

  get expiresAt(): Date {
    return new Date(this._expiresAt.getTime());
  }

  isExpired(now: Date): boolean {
    const validatedNow = assertValidPaymentTimestamp(now, 'now');
    return validatedNow.getTime() >= this._expiresAt.getTime();
  }
}
