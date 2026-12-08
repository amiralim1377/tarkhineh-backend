export const MENU_ITEM_CREATION_AUTHORIZATION_PORT = Symbol(
  'MENU_ITEM_CREATION_AUTHORIZATION_PORT',
);

export interface MenuItemCreationAuthorizationPort {
  canCreateMenuItem(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly ownerBranchId: string | null;
  }): Promise<boolean>;
}
