export const MENU_CATEGORY_UPDATE_AUTHORIZATION_PORT = Symbol(
  'MENU_CATEGORY_UPDATE_AUTHORIZATION_PORT',
);

export interface MenuCategoryUpdateAuthorizationPort {
  canUpdateMenuCategory(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly ownerBranchId: string | null;
  }): Promise<boolean>;
}
