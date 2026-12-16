export const PRICING_MENU_READ_PORT = Symbol('PRICING_MENU_READ_PORT');

export interface PricingMenuOffering {
  readonly branchMenuItemId: string;
  readonly menuItemId: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly isOrganizationActive: boolean;
  readonly isBranchActive: boolean;
  readonly isBranchMenuItemActive: boolean;
  readonly isMenuItemActive: boolean;
  readonly isAvailable: boolean;
  readonly basePriceInToman: number;
  readonly priceOverrideInToman: number | null;
}

export interface PricingMenuBranchSummary {
  readonly branchId: string;
  readonly organizationId: string;
  readonly isOrganizationActive: boolean;
  readonly isBranchActive: boolean;
}

export interface PricingMenuReadPort {
  findOfferingsByIds(
    branchMenuItemIds: readonly string[],
  ): Promise<ReadonlyMap<string, PricingMenuOffering>>;

  findBranchSummary(branchId: string): Promise<PricingMenuBranchSummary | null>;
}
