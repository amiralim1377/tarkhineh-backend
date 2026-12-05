export const MENU_ITEM_RESTORE_AUTHORIZATION_PORT = Symbol(
  'MENU_ITEM_RESTORE_AUTHORIZATION_PORT',
);

export interface MenuItemRestoreAuthorizationPort {
  canRestoreMenuItem(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly ownerBranchId: string | null;
  }): Promise<boolean>;
}
