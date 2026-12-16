export const BRANCH_STATUS_AUTHORIZATION_PORT = Symbol(
  'BRANCH_STATUS_AUTHORIZATION_PORT',
);

export interface BranchStatusAuthorizationPort {
  canManageBranchStatus(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly branchId: string;
  }): Promise<boolean>;
}
