export const BRANCH_MENU_CATEGORY_READ_AUTHORIZATION_PORT = Symbol(
  'BRANCH_MENU_CATEGORY_READ_AUTHORIZATION_PORT',
);

export interface BranchMenuCategoryReadAuthorizationPort {
  canReadBranchMenuCategory(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly branchId: string;
  }): Promise<boolean>;

  canReadBranchMenuCategories(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly branchId: string;
  }): Promise<boolean>;
}
