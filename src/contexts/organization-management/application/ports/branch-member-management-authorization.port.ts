export const BRANCH_MEMBER_MANAGEMENT_AUTHORIZATION_PORT = Symbol(
  'BRANCH_MEMBER_MANAGEMENT_AUTHORIZATION_PORT',
);

export interface BranchMemberManagementAuthorizationPort {
  canReadBranchMembers(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly branchId: string;
  }): Promise<boolean>;

  canManageBranchMemberStatus(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly branchId: string;
  }): Promise<boolean>;

  canRemoveBranchMember(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly branchId: string;
  }): Promise<boolean>;
}
