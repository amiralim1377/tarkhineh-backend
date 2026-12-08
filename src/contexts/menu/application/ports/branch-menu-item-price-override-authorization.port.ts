export const BRANCH_MENU_ITEM_PRICE_OVERRIDE_AUTHORIZATION_PORT = Symbol(
  'BRANCH_MENU_ITEM_PRICE_OVERRIDE_AUTHORIZATION_PORT',
);

export interface BranchMenuItemPriceOverrideAuthorizationPort {
  canChangeBranchMenuItemPriceOverride(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly branchId: string;
  }): Promise<boolean>;
}
