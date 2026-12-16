import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import type { PricingErrorCode } from './pricing-error-code.js';

export class InvalidPricingDataError extends DomainError {
  override readonly code: PricingErrorCode;

  constructor(code: PricingErrorCode, internalMessage: string) {
    super(internalMessage);
    this.code = code;
  }
}
