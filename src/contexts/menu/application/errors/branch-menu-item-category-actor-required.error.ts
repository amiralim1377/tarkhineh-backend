import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { BRANCH_MENU_ITEM_CATEGORY_APPLICATION_ERROR_CODE } from './branch-menu-item-category-application-error-code.js';

export class BranchMenuItemCategoryActorRequiredError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.AUTHENTICATION;

  override readonly code =
    BRANCH_MENU_ITEM_CATEGORY_APPLICATION_ERROR_CODE.ACTOR_REQUIRED;

  constructor() {
    super('An authenticated actor is required for this operation.');
  }
}
