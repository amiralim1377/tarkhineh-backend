import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { MENU_CATEGORY_APPLICATION_ERROR_CODE } from './menu-category-application-error-code.js';

export class MenuCategoryActorRequiredError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.AUTHENTICATION;

  override readonly code = MENU_CATEGORY_APPLICATION_ERROR_CODE.ACTOR_REQUIRED;

  constructor() {
    super('An authenticated actor is required for this operation.');
  }
}
