import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { BRANCH_MENU_ITEM_CATEGORY_APPLICATION_ERROR_CODE } from './branch-menu-item-category-application-error-code.js';

export class BranchMenuItemCategoryForbiddenError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.AUTHORIZATION;

  override readonly code =
    BRANCH_MENU_ITEM_CATEGORY_APPLICATION_ERROR_CODE.FORBIDDEN;

  constructor(reasonCode?: string) {
    super(
      'The actor is not authorized to manage branch menu item category assignments.',
      {
        metadata: reasonCode === undefined ? undefined : { reasonCode },
      },
    );
  }
}
