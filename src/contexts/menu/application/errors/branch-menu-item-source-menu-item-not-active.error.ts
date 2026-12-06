import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { BRANCH_MENU_ITEM_APPLICATION_ERROR_CODE } from './branch-menu-item-application-error-code.js';

export class BranchMenuItemSourceMenuItemNotActiveError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.BUSINESS_RULE;

  override readonly code =
    BRANCH_MENU_ITEM_APPLICATION_ERROR_CODE.SOURCE_MENU_ITEM_NOT_ACTIVE;

  constructor(menuItemId: string, status: string) {
    super(
      `Menu item "${menuItemId}" cannot be assigned to a branch because its status is "${status}". Only ACTIVE menu items can be assigned.`,
    );
  }
}
