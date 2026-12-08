import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { CART_APPLICATION_ERROR_CODE } from './cart-application-error-code.js';

export class GuestCartSessionInvalidError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.AUTHENTICATION;

  override readonly code = CART_APPLICATION_ERROR_CODE.GUEST_SESSION_INVALID;

  constructor(reason = 'Guest cart session is missing, invalid, expired, or revoked.') {
    super(reason);
  }
}
