import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { ORDER_APPLICATION_ERROR_CODE } from './order-application-error-code.js';

export class OrderCartNotFoundError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.NOT_FOUND;

  override readonly code = ORDER_APPLICATION_ERROR_CODE.CART_NOT_FOUND;

  constructor(cartId?: string | null) {
    super(
      cartId
        ? `Checkout cart "${cartId}" was not found.`
        : 'Customer does not have an active cart for checkout.',
    );
  }
}
