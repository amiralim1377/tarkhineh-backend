import type { BranchMenuCategory } from '../../domain/entities/branch-menu-category.js';

export const BRANCH_MENU_CATEGORY_PORT = Symbol('BRANCH_MENU_CATEGORY_PORT');

export interface BranchMenuCategoryPort {
  findById(
    organizationId: string,
    branchId: string,
    branchMenuCategoryId: string,
  ): Promise<BranchMenuCategory | null>;

  findByBranchAndMenuCategory(
    organizationId: string,
    branchId: string,
    menuCategoryId: string,
  ): Promise<BranchMenuCategory | null>;

  save(branchMenuCategory: BranchMenuCategory): Promise<void>;

  update(branchMenuCategory: BranchMenuCategory): Promise<void>;

  delete(
    organizationId: string,
    branchId: string,
    branchMenuCategoryId: string,
  ): Promise<void>;
}
