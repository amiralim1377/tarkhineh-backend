import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { CART_APPLICATION_ERROR_CODE } from './cart-application-error-code.js';

export class CartMenuItemNotFoundError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.NOT_FOUND;

  override readonly code = CART_APPLICATION_ERROR_CODE.MENU_ITEM_NOT_FOUND;

  constructor(branchMenuItemId: string) {
    super(`Branch menu item "${branchMenuItemId}" was not found.`);
  }
}
