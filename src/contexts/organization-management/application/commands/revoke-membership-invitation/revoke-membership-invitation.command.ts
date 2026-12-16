import { Command } from '@nestjs/cqrs';

export interface RevokeMembershipInvitationResult {
  readonly membershipInvitationId: string;
}

export class RevokeMembershipInvitationCommand extends Command<RevokeMembershipInvitationResult> {
  constructor(
    public readonly actorUserId: string,
    public readonly organizationId: string,
    public readonly invitationId: string,
  ) {
    super();
  }
}
