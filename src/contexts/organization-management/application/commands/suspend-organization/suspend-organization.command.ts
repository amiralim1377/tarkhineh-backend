import { Command } from '@nestjs/cqrs';

export interface SuspendOrganizationResult {
  readonly organizationId: string;
}

export class SuspendOrganizationCommand extends Command<SuspendOrganizationResult> {
  constructor(
    public readonly actorUserId: string,
    public readonly organizationId: string,
  ) {
    super();
  }
}
