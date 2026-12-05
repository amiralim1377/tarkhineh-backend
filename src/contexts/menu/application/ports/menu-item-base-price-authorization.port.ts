export const MENU_ITEM_BASE_PRICE_AUTHORIZATION_PORT = Symbol(
  'MENU_ITEM_BASE_PRICE_AUTHORIZATION_PORT',
);

export interface MenuItemBasePriceAuthorizationPort {
  canChangeMenuItemBasePrice(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly ownerBranchId: string | null;
  }): Promise<boolean>;
}
