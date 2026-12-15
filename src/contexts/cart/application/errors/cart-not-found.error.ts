import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { CART_APPLICATION_ERROR_CODE } from './cart-application-error-code.js';

export class CartNotFoundError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.NOT_FOUND;

  override readonly code = CART_APPLICATION_ERROR_CODE.NOT_FOUND;

  constructor(cartIdentifier: string) {
    super(`Cart "${cartIdentifier}" was not found.`);
  }
}
