export const PROMOTION_MENU_TARGET_LOOKUP = Symbol(
  'PROMOTION_MENU_TARGET_LOOKUP',
);

export interface PromotionMenuTargetBranchItemCategoryInfo {
  readonly branchMenuItemId: string;
  readonly menuItemId: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchMenuCategoryIds: readonly string[];
  readonly menuCategoryIds: readonly string[];
}

export interface PromotionMenuTargetValidationMenuItem {
  readonly id: string;
  readonly organizationId: string;
  readonly ownerBranchId: string | null;
}

export interface PromotionMenuTargetValidationBranchMenuItem {
  readonly id: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly menuItemId: string;
}

export interface PromotionMenuTargetValidationMenuCategory {
  readonly id: string;
  readonly organizationId: string;
  readonly ownerBranchId: string | null;
}

export interface PromotionMenuTargetValidationBranchMenuCategory {
  readonly id: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly menuCategoryId: string;
}

export interface PromotionMenuTargetLookup {
  findBranchMenuItemCategories(
    branchId: string,
    branchMenuItemIds: readonly string[],
  ): Promise<readonly PromotionMenuTargetBranchItemCategoryInfo[]>;

  findMenuItemsByIds(
    organizationId: string,
    ids: readonly string[],
  ): Promise<readonly PromotionMenuTargetValidationMenuItem[]>;

  findBranchMenuItemsByIds(
    organizationId: string,
    ids: readonly string[],
  ): Promise<readonly PromotionMenuTargetValidationBranchMenuItem[]>;

  findMenuCategoriesByIds(
    organizationId: string,
    ids: readonly string[],
  ): Promise<readonly PromotionMenuTargetValidationMenuCategory[]>;

  findBranchMenuCategoriesByIds(
    organizationId: string,
    ids: readonly string[],
  ): Promise<readonly PromotionMenuTargetValidationBranchMenuCategory[]>;
}
