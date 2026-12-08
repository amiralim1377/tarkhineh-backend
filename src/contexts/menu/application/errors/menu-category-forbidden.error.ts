import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { MENU_CATEGORY_APPLICATION_ERROR_CODE } from './menu-category-application-error-code.js';

export class MenuCategoryForbiddenError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.AUTHORIZATION;

  override readonly code = MENU_CATEGORY_APPLICATION_ERROR_CODE.FORBIDDEN;

  constructor(reasonCode?: string) {
    super(
      'The actor is not authorized to manage menu categories in this organization.',
      {
        metadata: reasonCode === undefined ? undefined : { reasonCode },
      },
    );
  }
}
