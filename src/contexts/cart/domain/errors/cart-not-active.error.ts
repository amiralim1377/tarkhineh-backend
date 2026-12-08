import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { CART_ERROR_CODE } from './cart.error.js';

export class CartNotActiveDomainError extends DomainError {
  override readonly category = ERROR_CATEGORY.CONFLICT;

  override readonly code = CART_ERROR_CODE.NOT_ACTIVE;

  constructor() {
    super('Cart is not active and cannot be modified.');
  }
}
