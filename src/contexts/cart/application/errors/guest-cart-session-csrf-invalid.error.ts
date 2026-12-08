import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { CART_APPLICATION_ERROR_CODE } from './cart-application-error-code.js';

export class GuestCartSessionCsrfInvalidError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.AUTHORIZATION;

  override readonly code =
    CART_APPLICATION_ERROR_CODE.GUEST_SESSION_CSRF_INVALID;

  constructor() {
    super('Guest cart CSRF token is missing or invalid.');
  }
}
