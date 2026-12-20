import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import type { OrderErrorCode } from './order-error-code.js';

export class InvalidOrderDataError extends DomainError {
  override readonly code: OrderErrorCode;

  constructor(code: OrderErrorCode, internalMessage: string) {
    super(internalMessage);
    this.code = code;
  }
}
