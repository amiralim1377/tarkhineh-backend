import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { CART_ITEM_CODE } from './cart-item.error.js';

export class CartItemQuantityDecreaseExceedsCurrentDomainError extends DomainError {
  override readonly category = ERROR_CATEGORY.CONFLICT;

  override readonly code = CART_ITEM_CODE.QUANTITY_DECREASE_EXCEEDS_CURRENT;

  constructor(currentQuantity: number, decrementAmount: number) {
    super(
      `Cannot decrease cart item quantity by "${decrementAmount}" because the current quantity is "${currentQuantity}".`,
    );
  }
}
