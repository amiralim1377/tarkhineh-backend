import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import {
  InvalidBranchMenuCategoryDataError,
  BRANCH_MENU_CATEGORY_CODE,
} from './invalid-branch-menu-category.error.js';

export class BranchMenuCategoryAlreadyAssignedDomainError extends InvalidBranchMenuCategoryDataError {
  override readonly category = ERROR_CATEGORY.CONFLICT;

  constructor(branchId: string, menuCategoryId: string) {
    super(
      BRANCH_MENU_CATEGORY_CODE.ALREADY_ASSIGNED,
      `Menu category "${menuCategoryId}" is already assigned to branch "${branchId}".`,
    );
  }
}
