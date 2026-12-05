export const MENU_ITEM_READ_AUTHORIZATION_PORT = Symbol(
  'MENU_ITEM_READ_AUTHORIZATION_PORT',
);

export interface MenuItemReadAuthorizationPort {
  canReadMenuItem(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly ownerBranchId: string | null;
  }): Promise<boolean>;
}
