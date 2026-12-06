import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { BRANCH_MENU_ITEM_APPLICATION_ERROR_CODE } from './branch-menu-item-application-error-code.js';

export class BranchMenuItemNotFoundError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.NOT_FOUND;

  override readonly code = BRANCH_MENU_ITEM_APPLICATION_ERROR_CODE.NOT_FOUND;

  constructor(
    organizationId: string,
    branchId: string,
    branchMenuItemId: string,
  ) {
    super(
      `Branch menu item "${branchMenuItemId}" was not found in branch "${branchId}" of organization "${organizationId}".`,
    );
  }
}
