import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import { ORDER_ERROR_CODE } from './order-error-code.js';

export class OrderCalculationOverflowError extends DomainError {
  override readonly code = ORDER_ERROR_CODE.CALCULATION_OVERFLOW;

  constructor(fieldName: string) {
    super(`Monetary calculation overflow on order field "${fieldName}".`);
  }
}
