export const PROMOTION_MENU_READ_PORT = Symbol('PROMOTION_MENU_READ_PORT');

export interface PromotionMenuBranchItemCategories {
  readonly branchMenuItemId: string;
  readonly menuItemId: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchMenuCategoryIds: readonly string[];
  readonly menuCategoryIds: readonly string[];
}

export interface PromotionMenuItemRef {
  readonly id: string;
  readonly organizationId: string;
  readonly ownerBranchId: string | null;
}

export interface PromotionBranchMenuItemRef {
  readonly id: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly menuItemId: string;
}

export interface PromotionMenuCategoryRef {
  readonly id: string;
  readonly organizationId: string;
  readonly ownerBranchId: string | null;
}

export interface PromotionBranchMenuCategoryRef {
  readonly id: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly menuCategoryId: string;
}

export interface PromotionPublicBranchOffering {
  readonly branchMenuItemId: string;
  readonly menuItemId: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly isOrderable: boolean;
  readonly effectivePriceInToman: number;
}

export interface PromotionMenuReadPort {
  findBranchMenuItemCategories(
    branchId: string,
    branchMenuItemIds: readonly string[],
  ): Promise<ReadonlyMap<string, PromotionMenuBranchItemCategories>>;

  findMenuItemsByIds(
    organizationId: string,
    ids: readonly string[],
  ): Promise<ReadonlyMap<string, PromotionMenuItemRef>>;

  findBranchMenuItemsByIds(
    organizationId: string,
    ids: readonly string[],
  ): Promise<ReadonlyMap<string, PromotionBranchMenuItemRef>>;

  findMenuCategoriesByIds(
    organizationId: string,
    ids: readonly string[],
  ): Promise<ReadonlyMap<string, PromotionMenuCategoryRef>>;

  findBranchMenuCategoriesByIds(
    organizationId: string,
    ids: readonly string[],
  ): Promise<ReadonlyMap<string, PromotionBranchMenuCategoryRef>>;

  findPublicBranchOfferingsByIds(
    branchMenuItemIds: readonly string[],
  ): Promise<ReadonlyMap<string, PromotionPublicBranchOffering>>;

  findBranchSummary(
    branchId: string,
  ): Promise<{ readonly branchId: string; readonly organizationId: string } | null>;
}
