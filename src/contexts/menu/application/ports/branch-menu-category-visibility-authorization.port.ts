export const BRANCH_MENU_CATEGORY_VISIBILITY_AUTHORIZATION_PORT = Symbol(
  'BRANCH_MENU_CATEGORY_VISIBILITY_AUTHORIZATION_PORT',
);

export interface BranchMenuCategoryVisibilityAuthorizationPort {
  canManageBranchMenuCategoryVisibility(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly branchId: string;
  }): Promise<boolean>;
}
