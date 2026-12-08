import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { BRANCH_MENU_ITEM_APPLICATION_ERROR_CODE } from './branch-menu-item-application-error-code.js';

export class BranchMenuItemForbiddenError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.AUTHORIZATION;

  override readonly code = BRANCH_MENU_ITEM_APPLICATION_ERROR_CODE.FORBIDDEN;

  constructor() {
    super('You are not allowed to assign menu items to this branch.');
  }
}
