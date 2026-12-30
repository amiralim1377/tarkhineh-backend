import { PAYMENT_ERROR_CODE } from '../errors/payment-error-code.js';
import {
  normalizeRequiredPaymentText,
  sanitizeProviderText,
} from './payment-validation.helper.js';

export class ProviderTransactionRef {
  private constructor(
    readonly providerTransactionId: string,
    readonly providerReference: string | null,
  ) {}

  static create(input: {
    readonly providerTransactionId: string;
    readonly providerReference?: string | null;
  }): ProviderTransactionRef {
    const providerTransactionId = normalizeRequiredPaymentText(
      input.providerTransactionId,
      'providerTransactionId',
      191,
      PAYMENT_ERROR_CODE.PROVIDER_TX_REF_INVALID,
    );
    const providerReference = sanitizeProviderText(
      input.providerReference,
      191,
    );

    return new ProviderTransactionRef(providerTransactionId, providerReference);
  }
}
