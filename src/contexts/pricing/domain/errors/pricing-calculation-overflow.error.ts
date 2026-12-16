import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import { PRICING_ERROR_CODE } from './pricing-error-code.js';

export class PricingCalculationOverflowError extends DomainError {
  override readonly code = PRICING_ERROR_CODE.CALCULATION_OVERFLOW;

  constructor(operation: string) {
    super(`Pricing monetary calculation "${operation}" exceeded safe integer bounds.`);
  }
}
