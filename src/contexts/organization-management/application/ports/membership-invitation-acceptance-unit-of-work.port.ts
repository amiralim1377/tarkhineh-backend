import type { MembershipInvitationPort } from './membership-invitation.port.js';
import type { OrganizationMembershipPort } from './organization-membership.port.js';
import type { BranchMembershipPort } from './branch-membership.port.js';

export const MEMBERSHIP_INVITATION_ACCEPTANCE_UNIT_OF_WORK = Symbol(
  'MEMBERSHIP_INVITATION_ACCEPTANCE_UNIT_OF_WORK',
);

export interface MembershipInvitationAcceptanceUnitOfWorkContext {
  readonly membershipInvitationRepository: MembershipInvitationPort;
  readonly organizationMembershipRepository: OrganizationMembershipPort;
  readonly branchMembershipRepository: BranchMembershipPort;
}

export interface MembershipInvitationAcceptanceUnitOfWork {
  execute<T>(
    operation: (
      context: MembershipInvitationAcceptanceUnitOfWorkContext,
    ) => Promise<T>,
  ): Promise<T>;
}
