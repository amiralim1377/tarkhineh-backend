import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { CART_ERROR_CODE } from './cart.error.js';

export class CartOwnerMismatchDomainError extends DomainError {
  override readonly category = ERROR_CATEGORY.AUTHORIZATION;

  override readonly code = CART_ERROR_CODE.OWNER_MISMATCH;

  constructor() {
    super('The requested operation is not allowed for this cart owner.');
  }
}
