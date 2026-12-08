import type {
  PublicBranchMenuCategoryReadModel,
  PublicBranchMenuItemsPageReadModel,
} from '../queries/public-menu.read-model.js';

export const PUBLIC_MENU_READ_PORT = Symbol('PUBLIC_MENU_READ_PORT');

export interface FindPublicBranchMenuCategoriesInput {
  readonly organizationId: string;
  readonly branchId: string;
}

export interface FindPublicBranchMenuCategoryItemsPageInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchMenuCategoryId: string;
  readonly offset: number;
  readonly limit: number;
}

export interface PublicMenuReadPort {
  findVisibleCategories(
    input: FindPublicBranchMenuCategoriesInput,
  ): Promise<readonly PublicBranchMenuCategoryReadModel[]>;

  findVisibleCategoryItemsPage(
    input: FindPublicBranchMenuCategoryItemsPageInput,
  ): Promise<PublicBranchMenuItemsPageReadModel>;
}
