export const BRANCH_MENU_ITEM_STATUS_AUTHORIZATION_PORT = Symbol(
  'BRANCH_MENU_ITEM_STATUS_AUTHORIZATION_PORT',
);

export interface BranchMenuItemStatusAuthorizationPort {
  canManageBranchMenuItemStatus(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly branchId: string;
  }): Promise<boolean>;
}
