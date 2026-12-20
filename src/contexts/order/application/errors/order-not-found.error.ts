import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { ORDER_APPLICATION_ERROR_CODE } from './order-application-error-code.js';

export class OrderNotFoundError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.NOT_FOUND;

  override readonly code = ORDER_APPLICATION_ERROR_CODE.NOT_FOUND;

  constructor(orderId: string) {
    super(`Order "${orderId}" was not found.`);
  }
}
