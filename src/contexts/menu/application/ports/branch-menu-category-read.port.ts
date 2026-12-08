import type { BranchMenuCategoryReadModel } from '../queries/branch-menu-category.read-model.js';
import type { MenuCategoryStatus } from '../../domain/types/menu-category-status.js';

export const BRANCH_MENU_CATEGORY_READ_PORT = Symbol(
  'BRANCH_MENU_CATEGORY_READ_PORT',
);

export interface FindBranchMenuCategoryByIdInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchMenuCategoryId: string;
}

export interface BranchMenuCategoryReadFilters {
  readonly organizationId: string;
  readonly branchId: string;

  /**
   * undefined: Do not filter by visibility.
   * true: Visible assignments only.
   * false: Hidden assignments only.
   */
  readonly isVisible?: boolean;

  /**
   * Filter by the status of the underlying MenuCategory.
   */
  readonly categoryStatus?: MenuCategoryStatus;

  readonly search?: string;
}

export interface FindBranchMenuCategoriesPageInput extends BranchMenuCategoryReadFilters {
  readonly offset: number;
  readonly limit: number;
}

export interface BranchMenuCategoryReadPage {
  readonly items: readonly BranchMenuCategoryReadModel[];
  readonly totalItems: number;
}

export interface BranchMenuCategoryReadPort {
  findById(
    input: FindBranchMenuCategoryByIdInput,
  ): Promise<BranchMenuCategoryReadModel | null>;

  findPage(
    input: FindBranchMenuCategoriesPageInput,
  ): Promise<BranchMenuCategoryReadPage>;
}
