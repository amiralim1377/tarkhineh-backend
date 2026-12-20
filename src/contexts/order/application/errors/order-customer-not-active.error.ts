import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { ORDER_APPLICATION_ERROR_CODE } from './order-application-error-code.js';

export class OrderCustomerNotActiveError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.AUTHORIZATION;

  override readonly code = ORDER_APPLICATION_ERROR_CODE.CUSTOMER_NOT_ACTIVE;

  constructor(customerId: string) {
    super(`Customer account "${customerId}" is not active.`);
  }
}
