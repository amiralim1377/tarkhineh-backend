import { Command } from '@nestjs/cqrs';

export interface UpdateOrganizationCommandInput {
  readonly name: string;
}

export interface UpdateOrganizationResult {
  readonly organizationId: string;
}

export class UpdateOrganizationCommand extends Command<UpdateOrganizationResult> {
  constructor(
    public readonly actorUserId: string,
    public readonly organizationId: string,
    public readonly input: UpdateOrganizationCommandInput,
  ) {
    super();
  }
}
