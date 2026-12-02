import type { MenuCategoryReadModel } from '../queries/menu-category.read-model.js';
import type { MenuCategoryStatus } from '../../domain/types/menu-category-status.js';

export const MENU_CATEGORY_READ_PORT = Symbol('MENU_CATEGORY_READ_PORT');

export interface FindMenuCategoryByIdInput {
  readonly organizationId: string;
  readonly menuCategoryId: string;
}

export interface MenuCategoryReadFilters {
  readonly organizationId: string;

  /**
   * undefined: Do not filter by branch ownership.
   * null: Return organization-owned categories only.
   * string: Return categories owned by the specified branch.
   */
  readonly ownerBranchId?: string | null;

  readonly status?: MenuCategoryStatus;
  readonly search?: string;
}

export interface FindMenuCategoriesPageInput extends MenuCategoryReadFilters {
  readonly offset: number;
  readonly limit: number;
}

export interface MenuCategoryReadPage {
  readonly items: readonly MenuCategoryReadModel[];
  readonly totalItems: number;
}

export interface MenuCategoryReadPort {
  findById(
    input: FindMenuCategoryByIdInput,
  ): Promise<MenuCategoryReadModel | null>;

  findPage(input: FindMenuCategoriesPageInput): Promise<MenuCategoryReadPage>;
}
