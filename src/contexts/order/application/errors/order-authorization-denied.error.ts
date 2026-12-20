import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { ORDER_APPLICATION_ERROR_CODE } from './order-application-error-code.js';

export class OrderAuthorizationDeniedError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.AUTHORIZATION;

  override readonly code = ORDER_APPLICATION_ERROR_CODE.AUTHORIZATION_DENIED;

  constructor(message = 'Actor is not authorized to perform this order operation.') {
    super(message);
  }
}
