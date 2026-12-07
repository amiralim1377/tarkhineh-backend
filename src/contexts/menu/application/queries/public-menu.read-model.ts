import type { BranchMenuItemAvailability } from '../../domain/types/branch-menu-item-availability.js';

export interface PublicBranchMenuCategoryReadModel {
  readonly branchMenuCategoryId: string;
  readonly menuCategoryId: string;

  readonly nameFa: string;
  readonly nameEn: string | null;

  readonly descriptionFa: string | null;
  readonly descriptionEn: string | null;

  readonly imageId: string | null;

  readonly displayOrder: number;
}

export interface PublicBranchMenuItemReadModel {
  readonly branchMenuItemId: string;
  readonly menuItemId: string;

  readonly nameFa: string;
  readonly nameEn: string | null;

  readonly descriptionFa: string | null;
  readonly descriptionEn: string | null;

  readonly imageId: string | null;

  /**
   * The final price charged by the branch in Toman.
   * This value is calculated from the branch price override
   * or the underlying menu item's base price.
   */
  readonly priceInToman: number;

  readonly availability: BranchMenuItemAvailability;

  readonly displayOrder: number;
}

export interface PublicBranchMenuItemsPageReadModel {
  readonly items: readonly PublicBranchMenuItemReadModel[];
  readonly totalItems: number;
}
