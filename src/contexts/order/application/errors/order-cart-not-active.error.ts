import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { ORDER_APPLICATION_ERROR_CODE } from './order-application-error-code.js';

export class OrderCartNotActiveError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.CONFLICT;

  override readonly code = ORDER_APPLICATION_ERROR_CODE.CART_NOT_ACTIVE;

  constructor(cartId: string, status: string) {
    super(`Cart "${cartId}" is not active (current status: "${status}").`);
  }
}
