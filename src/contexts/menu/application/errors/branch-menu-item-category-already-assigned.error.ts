import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { BRANCH_MENU_ITEM_CATEGORY_APPLICATION_ERROR_CODE } from './branch-menu-item-category-application-error-code.js';

export class BranchMenuItemCategoryAlreadyAssignedError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.CONFLICT;

  override readonly code =
    BRANCH_MENU_ITEM_CATEGORY_APPLICATION_ERROR_CODE.ALREADY_ASSIGNED;

  constructor(
    branchId: string,
    branchMenuItemId: string,
    branchMenuCategoryId: string,
  ) {
    super(
      `Menu item "${branchMenuItemId}" is already assigned to menu category "${branchMenuCategoryId}" in branch "${branchId}".`,
    );
  }
}
