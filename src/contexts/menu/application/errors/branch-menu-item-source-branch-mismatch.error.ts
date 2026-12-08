import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { BRANCH_MENU_ITEM_APPLICATION_ERROR_CODE } from './branch-menu-item-application-error-code.js';

export class BranchMenuItemSourceBranchMismatchError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.BUSINESS_RULE;

  override readonly code =
    BRANCH_MENU_ITEM_APPLICATION_ERROR_CODE.SOURCE_BRANCH_MISMATCH;

  constructor(
    menuItemId: string,
    ownerBranchId: string,
    targetBranchId: string,
  ) {
    super(
      `Menu item "${menuItemId}" belongs to branch "${ownerBranchId}" and cannot be assigned to branch "${targetBranchId}".`,
    );
  }
}
