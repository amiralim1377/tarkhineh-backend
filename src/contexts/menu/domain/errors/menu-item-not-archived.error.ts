import {
  InvalidMenuItemDataError,
  MENU_ITEM_CODE,
} from './invalid-menu-item.error.js';

export class MenuItemNotArchivedError extends InvalidMenuItemDataError {
  constructor() {
    super(
      MENU_ITEM_CODE.NOT_ARCHIVED_CANNOT_BE_RESTORED,
      'Menu item is not archived and cannot be restored.',
    );
  }
}
