import { Command } from '@nestjs/cqrs';

export interface RestoreMenuCategoryCommandInput {
  readonly organizationId: string;
  readonly menuCategoryId: string;
}

export class RestoreMenuCategoryCommand extends Command<void> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: RestoreMenuCategoryCommandInput,
  ) {
    super();
  }
}
