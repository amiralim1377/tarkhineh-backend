import { DomainError } from '../../../../shared/domain/errors/domain-error.js';

export const MENU_ITEM_CODE = {
  ID_REQUIRED: 'MENU_ITEM.ID_REQUIRED',
  ORGANIZATION_ID_REQUIRED: 'MENU_ITEM.ORGANIZATION_ID_REQUIRED',
  NAME_FA_REQUIRED: 'MENU_ITEM.NAME_FA_REQUIRED',

  STATUS_INVALID: 'MENU_ITEM.STATUS_INVALID',
  TIMESTAMPS_INVALID: 'MENU_ITEM.TIMESTAMPS_INVALID',

  ARCHIVED_CANNOT_BE_MODIFIED: 'MENU_ITEM.ARCHIVED_CANNOT_BE_MODIFIED',
  ARCHIVED_CANNOT_BE_ACTIVATED: 'MENU_ITEM.ARCHIVED_CANNOT_BE_ACTIVATED',
  OWNER_BRANCH_ID_INVALID: 'MENU_ITEM.OWNER_BRANCH_ID_INVALID',
  NOT_ARCHIVED_CANNOT_BE_RESTORED: 'MENU_ITEM.NOT_ARCHIVED_CANNOT_BE_RESTORED',
} as const;

export type MenuItemDataErrorCode =
  (typeof MENU_ITEM_CODE)[keyof typeof MENU_ITEM_CODE];

export class InvalidMenuItemDataError extends DomainError {
  override readonly code: MenuItemDataErrorCode;

  constructor(code: MenuItemDataErrorCode, internalMessage: string) {
    super(internalMessage);
    this.code = code;
  }
}
