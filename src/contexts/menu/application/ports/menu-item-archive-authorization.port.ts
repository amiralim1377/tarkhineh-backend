export const MENU_ITEM_ARCHIVE_AUTHORIZATION_PORT = Symbol(
  'MENU_ITEM_ARCHIVE_AUTHORIZATION_PORT',
);

export interface MenuItemArchiveAuthorizationPort {
  canArchiveMenuItem(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly ownerBranchId: string | null;
  }): Promise<boolean>;
}
