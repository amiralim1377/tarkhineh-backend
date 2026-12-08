import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { BRANCH_MENU_CATEGORY_APPLICATION_ERROR_CODE } from './branch-menu-category-application-error-code.js';

export class BranchMenuCategoryAlreadyAssignedError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.CONFLICT;

  override readonly code =
    BRANCH_MENU_CATEGORY_APPLICATION_ERROR_CODE.ALREADY_ASSIGNED;

  constructor(branchId: string, menuCategoryId: string) {
    super(
      `Menu category "${menuCategoryId}" is already assigned to branch "${branchId}".`,
    );
  }
}
