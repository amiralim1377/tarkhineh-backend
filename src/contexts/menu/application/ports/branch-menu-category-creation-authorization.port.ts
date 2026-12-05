export const BRANCH_MENU_CATEGORY_CREATION_AUTHORIZATION_PORT = Symbol(
  'BRANCH_MENU_CATEGORY_CREATION_AUTHORIZATION_PORT',
);

export interface BranchMenuCategoryCreationAuthorizationPort {
  canCreateBranchMenuCategory(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly branchId: string;
  }): Promise<boolean>;
}
