import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { MENU_ITEM_APPLICATION_ERROR_CODE } from './menu-item-application-error-code.js';

export class MenuItemForbiddenError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.AUTHORIZATION;

  override readonly code = MENU_ITEM_APPLICATION_ERROR_CODE.FORBIDDEN;

  constructor(reasonCode?: string) {
    super(
      'The actor is not authorized to manage menu items in this organization.',
      {
        metadata: reasonCode === undefined ? undefined : { reasonCode },
      },
    );
  }
}
