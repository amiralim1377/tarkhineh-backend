export const BRANCH_MENU_ITEM_CATEGORY_REMOVAL_AUTHORIZATION_PORT = Symbol(
  'BRANCH_MENU_ITEM_CATEGORY_REMOVAL_AUTHORIZATION_PORT',
);

export interface BranchMenuItemCategoryRemovalAuthorizationPort {
  canRemoveBranchMenuItemCategory(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly branchId: string;
  }): Promise<boolean>;
}
