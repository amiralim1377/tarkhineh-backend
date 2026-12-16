import { Command } from '@nestjs/cqrs';

export interface UpdateOrganizationResult {
  readonly organizationId: string;
}

export interface UpdateOrganizationCommandInput {
  readonly name: string;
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
