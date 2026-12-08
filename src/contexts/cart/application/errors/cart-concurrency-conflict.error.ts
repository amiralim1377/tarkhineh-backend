import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { CART_APPLICATION_ERROR_CODE } from './cart-application-error-code.js';

export class CartConcurrencyConflictError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.CONFLICT;

  override readonly code = CART_APPLICATION_ERROR_CODE.CONCURRENCY_CONFLICT;

  constructor(cartId: string) {
    super(`Cart "${cartId}" was modified concurrently. Please retry.`);
  }
}
