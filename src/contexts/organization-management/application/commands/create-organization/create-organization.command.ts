import { Command } from '@nestjs/cqrs';

export interface CreateOrganizationCommandInput {
  readonly name: string;
  readonly slug: string;
}
export interface CreateOrganizationResult {
  readonly organizationId: string;
}

export class CreateOrganizationCommand extends Command<CreateOrganizationResult> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: CreateOrganizationCommandInput,
  ) {
    super();
  }
}
