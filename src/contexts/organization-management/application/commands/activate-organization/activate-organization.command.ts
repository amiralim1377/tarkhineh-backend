import { Command } from '@nestjs/cqrs';

export interface ActivateOrganizationResult {
  readonly organizationId: string;
}

export class ActivateOrganizationCommand extends Command<ActivateOrganizationResult> {
  constructor(
    public readonly actorUserId: string,
    public readonly organizationId: string,
  ) {
    super();
  }
}
