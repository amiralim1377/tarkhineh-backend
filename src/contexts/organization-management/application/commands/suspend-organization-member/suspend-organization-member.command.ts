import { Command } from '@nestjs/cqrs';

export interface SuspendOrganizationMemberResult {
  readonly organizationMembershipId: string;
}

export class SuspendOrganizationMemberCommand extends Command<SuspendOrganizationMemberResult> {
  constructor(
    public readonly actorUserId: string,
    public readonly organizationId: string,
    public readonly membershipId: string,
  ) {
    super();
  }
}
