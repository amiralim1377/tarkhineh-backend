import { Command } from '@nestjs/cqrs';

export interface ArchiveMenuItemCommandInput {
  readonly organizationId: string;
  readonly menuItemId: string;
}

export class ArchiveMenuItemCommand extends Command<void> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: ArchiveMenuItemCommandInput,
  ) {
    super();
  }
}
