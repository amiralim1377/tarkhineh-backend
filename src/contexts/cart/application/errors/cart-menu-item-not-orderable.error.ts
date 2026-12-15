import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { CART_APPLICATION_ERROR_CODE } from './cart-application-error-code.js';

export class CartMenuItemNotOrderableError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.BUSINESS_RULE;

  override readonly code = CART_APPLICATION_ERROR_CODE.MENU_ITEM_NOT_ORDERABLE;

  constructor(branchMenuItemId: string, reason: string) {
    super(
      `Branch menu item "${branchMenuItemId}" cannot be added to cart: ${reason}.`,
      {
        params: { reason },
      },
    );
  }
}
