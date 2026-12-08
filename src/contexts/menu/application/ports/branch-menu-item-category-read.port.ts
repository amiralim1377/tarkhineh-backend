import type { BranchMenuItemCategoryReadModel } from '../queries/branch-menu-item-category.read-model.js';

export const BRANCH_MENU_ITEM_CATEGORY_READ_PORT = Symbol(
  'BRANCH_MENU_ITEM_CATEGORY_READ_PORT',
);

export interface FindBranchMenuItemCategoriesPageInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchMenuCategoryId: string;
  readonly offset: number;
  readonly limit: number;
}

export interface BranchMenuItemCategoryReadPage {
  readonly items: readonly BranchMenuItemCategoryReadModel[];
  readonly totalItems: number;
}

export interface BranchMenuItemCategoryReadPort {
  findPage(
    input: FindBranchMenuItemCategoriesPageInput,
  ): Promise<BranchMenuItemCategoryReadPage>;
}
