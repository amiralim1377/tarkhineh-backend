export const BRANCH_MENU_ITEM_CATEGORY_CREATION_AUTHORIZATION_PORT = Symbol(
  'BRANCH_MENU_ITEM_CATEGORY_CREATION_AUTHORIZATION_PORT',
);

export interface BranchMenuItemCategoryCreationAuthorizationPort {
  canAssignBranchMenuItemCategory(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly branchId: string;
  }): Promise<boolean>;
}
