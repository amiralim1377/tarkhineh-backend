import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { BRANCH_MENU_CATEGORY_APPLICATION_ERROR_CODE } from './branch-menu-category-application-error-code.js';

export class BranchMenuCategorySourceCategoryArchivedError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.CONFLICT;

  override readonly code =
    BRANCH_MENU_CATEGORY_APPLICATION_ERROR_CODE.SOURCE_CATEGORY_ARCHIVED;

  constructor(organizationId: string, menuCategoryId: string) {
    super(
      `Archived menu category "${menuCategoryId}" cannot be assigned to a branch in organization "${organizationId}".`,
    );
  }
}
