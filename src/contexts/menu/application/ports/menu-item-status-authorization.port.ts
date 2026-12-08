export const MENU_ITEM_STATUS_AUTHORIZATION_PORT = Symbol(
  'MENU_ITEM_STATUS_AUTHORIZATION_PORT',
);

export interface MenuItemStatusAuthorizationPort {
  canManageMenuItemStatus(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly ownerBranchId: string | null;
  }): Promise<boolean>;
}
