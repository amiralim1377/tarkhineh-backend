import type { MembershipInvitationScope } from '../../domain/types/membership-invitation-scope.js';
import type { MembershipInvitationStatus } from '../../domain/types/membership-invitation-status.js';
import type { MembershipInvitationReadModel } from '../read-models/membership-invitation.read-model.js';

export const MEMBERSHIP_INVITATION_READ_PORT = Symbol(
  'MEMBERSHIP_INVITATION_READ_PORT',
);

export interface FindMembershipInvitationsPageInput {
  readonly organizationId: string;
  readonly branchId?: string;
  readonly scope?: MembershipInvitationScope;
  readonly status?: MembershipInvitationStatus;
  readonly offset: number;
  readonly limit: number;
}

export interface MembershipInvitationReadPage {
  readonly items: readonly MembershipInvitationReadModel[];
  readonly totalItems: number;
}

export interface MembershipInvitationReadPort {
  findPage(
    input: FindMembershipInvitationsPageInput,
  ): Promise<MembershipInvitationReadPage>;
}
