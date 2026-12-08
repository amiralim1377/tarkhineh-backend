import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { BRANCH_MENU_ITEM_APPLICATION_ERROR_CODE } from './branch-menu-item-application-error-code.js';

export class BranchMenuItemAlreadyAssignedError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.CONFLICT;

  override readonly code =
    BRANCH_MENU_ITEM_APPLICATION_ERROR_CODE.ALREADY_ASSIGNED;

  constructor(organizationId: string, branchId: string, menuItemId: string) {
    super(
      `Menu item "${menuItemId}" is already assigned to branch "${branchId}" in organization "${organizationId}".`,
    );
  }
}
