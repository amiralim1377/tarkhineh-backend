export const CART_MENU_READ_PORT = Symbol('CART_MENU_READ_PORT');

export interface CartMenuOffering {
  readonly branchMenuItemId: string;
  readonly menuItemId: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly isOrganizationActive: boolean;
  readonly isBranchActive: boolean;
  readonly isBranchMenuItemActive: boolean;
  readonly isMenuItemActive: boolean;
  readonly isAvailable: boolean;
  readonly nameFa: string;
  readonly nameEn: string | null;
  readonly imageId: string | null;
  readonly effectivePriceInToman: number;
}

export interface CartMenuBranchSummary {
  readonly branchId: string;
  readonly organizationId: string;
  readonly nameFa: string;
  readonly nameEn: string | null;
  readonly isOrganizationActive: boolean;
  readonly isBranchActive: boolean;
}

export interface CartMenuReadPort {
  findOfferingById(branchMenuItemId: string): Promise<CartMenuOffering | null>;

  findOfferingsByIds(
    branchMenuItemIds: readonly string[],
  ): Promise<ReadonlyMap<string, CartMenuOffering>>;

  findBranchSummary(branchId: string): Promise<CartMenuBranchSummary | null>;
}
