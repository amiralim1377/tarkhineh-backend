import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { CART_ITEM_CODE } from './cart-item.error.js';

export class CartItemQuantityWouldBecomeNonPositiveDomainError extends DomainError {
  override readonly category = ERROR_CATEGORY.CONFLICT;

  override readonly code = CART_ITEM_CODE.QUANTITY_WOULD_BECOME_NON_POSITIVE;

  constructor(currentQuantity: number, decrementBy: number) {
    super(
      `Cannot decrease cart item quantity by "${decrementBy}" because it would result in a non-positive quantity (current: "${currentQuantity}").`,
    );
  }
}
