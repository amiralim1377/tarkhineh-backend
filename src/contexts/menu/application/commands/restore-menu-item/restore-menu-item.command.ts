import { Command } from '@nestjs/cqrs';

export interface RestoreMenuItemCommandInput {
  readonly organizationId: string;
  readonly menuItemId: string;
}

export class RestoreMenuItemCommand extends Command<void> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: RestoreMenuItemCommandInput,
  ) {
    super();
  }
}
