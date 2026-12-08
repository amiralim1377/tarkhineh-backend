import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { CART_APPLICATION_ERROR_CODE } from './cart-application-error-code.js';

export class GuestCartNotFoundError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.NOT_FOUND;

  override readonly code = CART_APPLICATION_ERROR_CODE.GUEST_CART_NOT_FOUND;

  constructor() {
    super('No active guest cart was found for the current guest session.');
  }
}
