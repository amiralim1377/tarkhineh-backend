import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { CART_APPLICATION_ERROR_CODE } from './cart-application-error-code.js';

export class CartMenuItemNotAvailableError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.BUSINESS_RULE;

  override readonly code = CART_APPLICATION_ERROR_CODE.MENU_ITEM_NOT_AVAILABLE;

  constructor(branchMenuItemId: string) {
    super(`Branch menu item "${branchMenuItemId}" is currently unavailable.`);
  }
}
