import type { BranchMenuItemCategory } from '../../domain/entities/branch-menu-item-category.js';

export const BRANCH_MENU_ITEM_CATEGORY_PORT = Symbol(
  'BRANCH_MENU_ITEM_CATEGORY_PORT',
);

export interface BranchMenuItemCategoryPort {
  findById(
    organizationId: string,
    branchId: string,
    branchMenuItemCategoryId: string,
  ): Promise<BranchMenuItemCategory | null>;

  findByBranchMenuItemAndBranchMenuCategory(
    organizationId: string,
    branchId: string,
    branchMenuItemId: string,
    branchMenuCategoryId: string,
  ): Promise<BranchMenuItemCategory | null>;

  save(assignment: BranchMenuItemCategory): Promise<void>;

  update(assignment: BranchMenuItemCategory): Promise<void>;

  delete(
    organizationId: string,
    branchId: string,
    branchMenuItemCategoryId: string,
  ): Promise<void>;
}
