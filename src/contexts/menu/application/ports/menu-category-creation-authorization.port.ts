export const MENU_CATEGORY_CREATION_AUTHORIZATION_PORT = Symbol(
  'MENU_CATEGORY_CREATION_AUTHORIZATION_PORT',
);

export interface MenuCategoryCreationAuthorizationPort {
  canCreateMenuCategory(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly ownerBranchId: string | null;
  }): Promise<boolean>;
}
