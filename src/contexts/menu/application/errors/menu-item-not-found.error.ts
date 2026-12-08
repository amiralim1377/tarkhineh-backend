import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { MENU_ITEM_APPLICATION_ERROR_CODE } from './menu-item-application-error-code.js';

export class MenuItemNotFoundError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.NOT_FOUND;

  override readonly code = MENU_ITEM_APPLICATION_ERROR_CODE.NOT_FOUND;

  constructor(organizationId: string, menuItemId: string) {
    super(
      `Menu item "${menuItemId}" was not found in organization "${organizationId}".`,
    );
  }
}
