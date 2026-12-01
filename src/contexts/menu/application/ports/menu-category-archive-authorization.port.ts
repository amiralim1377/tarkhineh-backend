export const MENU_CATEGORY_ARCHIVE_AUTHORIZATION_PORT = Symbol(
  'MENU_CATEGORY_ARCHIVE_AUTHORIZATION_PORT',
);

export interface MenuCategoryArchiveAuthorizationPort {
  canArchiveMenuCategory(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly ownerBranchId: string | null;
  }): Promise<boolean>;
}
