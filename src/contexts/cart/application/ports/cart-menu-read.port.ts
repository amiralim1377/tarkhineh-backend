export const CART_MENU_READ_PORT = Symbol('CART_MENU_READ_PORT');

export type CartMenuOfferingUnavailableReason =
  | 'ORGANIZATION_INACTIVE'
  | 'BRANCH_INACTIVE'
  | 'BRANCH_MENU_ITEM_INACTIVE'
  | 'MENU_ITEM_INACTIVE'
  | 'ITEM_UNAVAILABLE';

export interface CartMenuOffering {
  readonly branchMenuItemId: string;
  readonly menuItemId: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly isOrderable: boolean;
  readonly unavailableReason: CartMenuOfferingUnavailableReason | null;
  readonly nameFa: string;
  readonly nameEn: string | null;
  readonly imageId: string | null;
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
