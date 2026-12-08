export const BRANCH_MENU_ITEM_CATEGORY_DISPLAY_ORDER_AUTHORIZATION_PORT =
  Symbol('BRANCH_MENU_ITEM_CATEGORY_DISPLAY_ORDER_AUTHORIZATION_PORT');

export interface BranchMenuItemCategoryDisplayOrderAuthorizationPort {
  canManageBranchMenuItemCategoryDisplayOrder(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly branchId: string;
  }): Promise<boolean>;
}
