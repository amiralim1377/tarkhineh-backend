import { DomainError } from '../../../../shared/domain/errors/domain-error.js';

export const BRANCH_MENU_ITEM_CATEGORY_CODE = {
  ID_REQUIRED: 'BRANCH_MENU_ITEM_CATEGORY.ID_REQUIRED',
  ORGANIZATION_ID_REQUIRED:
    'BRANCH_MENU_ITEM_CATEGORY.ORGANIZATION_ID_REQUIRED',
  BRANCH_ID_REQUIRED: 'BRANCH_MENU_ITEM_CATEGORY.BRANCH_ID_REQUIRED',
  BRANCH_MENU_ITEM_ID_REQUIRED:
    'BRANCH_MENU_ITEM_CATEGORY.BRANCH_MENU_ITEM_ID_REQUIRED',
  BRANCH_MENU_CATEGORY_ID_REQUIRED:
    'BRANCH_MENU_ITEM_CATEGORY.BRANCH_MENU_CATEGORY_ID_REQUIRED',
  DISPLAY_ORDER_INVALID: 'BRANCH_MENU_ITEM_CATEGORY.DISPLAY_ORDER_INVALID',
  TIMESTAMPS_INVALID: 'BRANCH_MENU_ITEM_CATEGORY.TIMESTAMPS_INVALID',

  ALREADY_ASSIGNED: 'BRANCH_MENU_ITEM_CATEGORY.ALREADY_ASSIGNED',
} as const;

export type BranchMenuItemCategoryDataErrorCode =
  (typeof BRANCH_MENU_ITEM_CATEGORY_CODE)[keyof typeof BRANCH_MENU_ITEM_CATEGORY_CODE];

export class InvalidBranchMenuItemCategoryDataError extends DomainError {
  override readonly code: BranchMenuItemCategoryDataErrorCode;

  constructor(
    code: BranchMenuItemCategoryDataErrorCode,
    internalMessage: string,
  ) {
    super(internalMessage);
    this.code = code;
  }
}
