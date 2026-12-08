import { DomainError } from '../../../../shared/domain/errors/domain-error.js';

export const BRANCH_MENU_CATEGORY_CODE = {
  ID_REQUIRED: 'BRANCH_MENU_CATEGORY.ID_REQUIRED',
  ORGANIZATION_ID_REQUIRED: 'BRANCH_MENU_CATEGORY.ORGANIZATION_ID_REQUIRED',
  BRANCH_ID_REQUIRED: 'BRANCH_MENU_CATEGORY.BRANCH_ID_REQUIRED',
  MENU_CATEGORY_ID_REQUIRED: 'BRANCH_MENU_CATEGORY.MENU_CATEGORY_ID_REQUIRED',
  IS_VISIBLE_INVALID: 'BRANCH_MENU_CATEGORY.IS_VISIBLE_INVALID',
  DISPLAY_ORDER_INVALID: 'BRANCH_MENU_CATEGORY.DISPLAY_ORDER_INVALID',
  TIMESTAMPS_INVALID: 'BRANCH_MENU_CATEGORY.TIMESTAMPS_INVALID',
  ALREADY_ASSIGNED: 'BRANCH_MENU_CATEGORY.ALREADY_ASSIGNED',
} as const;

export type BranchMenuCategoryDataErrorCode =
  (typeof BRANCH_MENU_CATEGORY_CODE)[keyof typeof BRANCH_MENU_CATEGORY_CODE];

export class InvalidBranchMenuCategoryDataError extends DomainError {
  override readonly code: BranchMenuCategoryDataErrorCode;

  constructor(code: BranchMenuCategoryDataErrorCode, internalMessage: string) {
    super(internalMessage);
    this.code = code;
  }
}
