import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { CART_ERROR_CODE } from './cart.error.js';

export class CartItemNotFoundDomainError extends DomainError {
  override readonly category = ERROR_CATEGORY.NOT_FOUND;

  override readonly code = CART_ERROR_CODE.ITEM_NOT_FOUND;

  constructor(cartItemId: string) {
    super(`Cart item "${cartItemId}" was not found.`);
  }
}
