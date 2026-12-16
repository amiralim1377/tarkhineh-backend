export const BRANCH_READ_AUTHORIZATION_PORT = Symbol(
  'BRANCH_READ_AUTHORIZATION_PORT',
);

export interface BranchReadAuthorizationPort {
  canReadBranches(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
  }): Promise<boolean>;

  canReadBranch(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly branchId: string;
  }): Promise<boolean>;
}
