import { Command } from '@nestjs/cqrs';

export interface ActivateOrganizationMemberResult {
  readonly organizationMembershipId: string;
}

export class ActivateOrganizationMemberCommand extends Command<ActivateOrganizationMemberResult> {
  constructor(
    public readonly actorUserId: string,
    public readonly organizationId: string,
    public readonly membershipId: string,
  ) {
    super();
  }
}
