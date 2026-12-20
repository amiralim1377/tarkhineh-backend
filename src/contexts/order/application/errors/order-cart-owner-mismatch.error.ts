import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { ORDER_APPLICATION_ERROR_CODE } from './order-application-error-code.js';

export class OrderCartOwnerMismatchError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.AUTHORIZATION;

  override readonly code = ORDER_APPLICATION_ERROR_CODE.CART_ACCESS_DENIED;

  constructor(cartId: string) {
    super(`Cart "${cartId}" does not belong to the authenticated customer.`);
  }
}
