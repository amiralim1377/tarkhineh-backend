export const MENU_CATEGORY_RESTORE_AUTHORIZATION_PORT = Symbol(
  'MENU_CATEGORY_RESTORE_AUTHORIZATION_PORT',
);

export interface MenuCategoryRestoreAuthorizationPort {
  canRestoreMenuCategory(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly ownerBranchId: string | null;
  }): Promise<boolean>;
}
