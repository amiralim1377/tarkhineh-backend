import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { CartStatus } from '../enums/cart-status.enum.js';
import { CART_ERROR_CODE } from './cart.error.js';

export class CartStatusTransitionNotAllowedDomainError extends DomainError {
  override readonly category = ERROR_CATEGORY.CONFLICT;

  override readonly code = CART_ERROR_CODE.STATUS_TRANSITION_NOT_ALLOWED;

  constructor(currentStatus: CartStatus, targetStatus: CartStatus) {
    super(
      `Cart status cannot be changed from "${currentStatus}" to "${targetStatus}".`,
    );
  }
}
