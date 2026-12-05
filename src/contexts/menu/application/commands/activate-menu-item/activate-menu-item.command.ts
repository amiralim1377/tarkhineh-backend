import { Command } from '@nestjs/cqrs';

export interface ActivateMenuItemCommandInput {
  readonly organizationId: string;
  readonly menuItemId: string;
}

export class ActivateMenuItemCommand extends Command<void> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: ActivateMenuItemCommandInput,
  ) {
    super();
  }
}
