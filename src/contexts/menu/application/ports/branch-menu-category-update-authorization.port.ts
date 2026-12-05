export const BRANCH_MENU_CATEGORY_UPDATE_AUTHORIZATION_PORT = Symbol(
  'BRANCH_MENU_CATEGORY_UPDATE_AUTHORIZATION_PORT',
);

export interface BranchMenuCategoryUpdateAuthorizationPort {
  canChangeBranchMenuCategoryDisplayOrder(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly branchId: string;
  }): Promise<boolean>;
}
