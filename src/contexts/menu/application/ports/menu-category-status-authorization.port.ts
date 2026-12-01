export const MENU_CATEGORY_STATUS_AUTHORIZATION_PORT = Symbol(
  'MENU_CATEGORY_STATUS_AUTHORIZATION_PORT',
);

export interface MenuCategoryStatusAuthorizationPort {
  canManageMenuCategoryStatus(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly ownerBranchId: string | null;
  }): Promise<boolean>;
}
