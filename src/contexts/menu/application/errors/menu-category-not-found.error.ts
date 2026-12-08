import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { MENU_CATEGORY_APPLICATION_ERROR_CODE } from './menu-category-application-error-code.js';

export class MenuCategoryNotFoundError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.NOT_FOUND;

  override readonly code = MENU_CATEGORY_APPLICATION_ERROR_CODE.NOT_FOUND;

  constructor(organizationId: string, menuCategoryId: string) {
    super(
      `Menu category "${menuCategoryId}" was not found in organization "${organizationId}".`,
    );
  }
}
