export const MENU_ITEM_UPDATE_AUTHORIZATION_PORT = Symbol(
  'MENU_ITEM_UPDATE_AUTHORIZATION_PORT',
);

export interface MenuItemUpdateAuthorizationPort {
  canUpdateMenuItem(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly ownerBranchId: string | null;
  }): Promise<boolean>;
}
