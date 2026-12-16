import { Command } from '@nestjs/cqrs';

export interface RemoveOrganizationMemberResult {
  readonly organizationMembershipId: string;
}

export class RemoveOrganizationMemberCommand extends Command<RemoveOrganizationMemberResult> {
  constructor(
    public readonly actorUserId: string,
    public readonly organizationId: string,
    public readonly membershipId: string,
  ) {
    super();
  }
}
