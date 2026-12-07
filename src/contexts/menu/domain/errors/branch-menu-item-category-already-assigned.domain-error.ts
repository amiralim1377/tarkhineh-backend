import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { BRANCH_MENU_ITEM_CATEGORY_CODE } from './invalid-branch-menu-item-category.error.js';

export class BranchMenuItemCategoryAlreadyAssignedDomainError extends DomainError {
  override readonly category = ERROR_CATEGORY.CONFLICT;

  override readonly code = BRANCH_MENU_ITEM_CATEGORY_CODE.ALREADY_ASSIGNED;

  constructor(
    organizationId: string,
    branchId: string,
    branchMenuItemId: string,
    branchMenuCategoryId: string,
  ) {
    super(
      `Menu item "${branchMenuItemId}" is already assigned to menu category "${branchMenuCategoryId}" in branch "${branchId}" of organization "${organizationId}".`,
    );
  }
}
