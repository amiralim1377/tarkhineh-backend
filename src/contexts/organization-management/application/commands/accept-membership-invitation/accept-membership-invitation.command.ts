import { Command } from '@nestjs/cqrs';

export interface AcceptMembershipInvitationResult {
  readonly organizationId: string;
  readonly branchId: string | null;
  readonly organizationMembershipId: string;
  readonly branchMembershipId: string | null;
}

export class AcceptMembershipInvitationCommand extends Command<AcceptMembershipInvitationResult> {
  constructor(
    public readonly actorUserId: string,
    public readonly token: string,
  ) {
    super();
  }
}
