import { Command } from '@nestjs/cqrs';

export interface ArchiveMenuCategoryCommandInput {
  readonly organizationId: string;
  readonly menuCategoryId: string;
}

export class ArchiveMenuCategoryCommand extends Command<void> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: ArchiveMenuCategoryCommandInput,
  ) {
    super();
  }
}
