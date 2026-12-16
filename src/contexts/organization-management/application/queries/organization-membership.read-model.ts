import type { MembershipStatus } from '../../domain/types/lifecycle-status.js';

export interface OrganizationMembershipReadModel {
  readonly id: string;
  readonly organizationId: string;
  readonly userId: string;
  readonly status: MembershipStatus;
  readonly user: {
    readonly email: string | null;
    readonly displayName: string | null;
  };
  readonly createdAt: Date;
  readonly updatedAt: Date;
}
