import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { CART_APPLICATION_ERROR_CODE } from './cart-application-error-code.js';

export class ActiveCartAlreadyExistsError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.CONFLICT;

  override readonly code =
    CART_APPLICATION_ERROR_CODE.ACTIVE_CART_ALREADY_EXISTS;

  constructor(ownerType: string) {
    super(`An active cart already exists for this ${ownerType.toLowerCase()}.`);
  }
}
