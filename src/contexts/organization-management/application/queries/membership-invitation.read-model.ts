import type { MembershipInvitationScope } from '../../domain/types/membership-invitation-scope.js';
import type { MembershipInvitationStatus } from '../../domain/types/membership-invitation-status.js';

export interface MembershipInvitationReadModel {
  readonly id: string;
  readonly organizationId: string;
  readonly branchId: string | null;
  readonly email: string;
  readonly inviterUserId: string;
  readonly scope: MembershipInvitationScope;
  readonly status: MembershipInvitationStatus;
  readonly expiresAt: Date;
  readonly acceptedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}
