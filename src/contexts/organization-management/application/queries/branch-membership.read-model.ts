import type { MembershipStatus } from '../../domain/types/lifecycle-status.js';

export interface BranchMembershipReadModel {
  readonly id: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly organizationMembershipId: string;
  readonly userId: string;
  readonly status: MembershipStatus;
  readonly organizationMembershipStatus: MembershipStatus;
  readonly user: {
    readonly email: string | null;
    readonly displayName: string | null;
  };
  readonly createdAt: Date;
  readonly updatedAt: Date;
}
