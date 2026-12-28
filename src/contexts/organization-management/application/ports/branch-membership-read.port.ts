import type { MembershipStatus } from '../../domain/types/lifecycle-status.js';
import type { BranchMembershipReadModel } from '../read-models/branch-membership.read-model.js';

export const BRANCH_MEMBERSHIP_READ_PORT = Symbol(
  'BRANCH_MEMBERSHIP_READ_PORT',
);

export interface FindBranchMembersPageInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly status?: MembershipStatus;
  readonly search?: string;
  readonly offset: number;
  readonly limit: number;
}

export interface BranchMembershipReadPage {
  readonly items: readonly BranchMembershipReadModel[];
  readonly totalItems: number;
}

export interface BranchMembershipReadPort {
  findById(
    organizationId: string,
    branchId: string,
    membershipId: string,
  ): Promise<BranchMembershipReadModel | null>;

  findPage(
    input: FindBranchMembersPageInput,
  ): Promise<BranchMembershipReadPage>;
}
