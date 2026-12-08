import { Command } from '@nestjs/cqrs';

export interface DeactivateMenuCategoryCommandInput {
  readonly organizationId: string;
  readonly menuCategoryId: string;
}

export class DeactivateMenuCategoryCommand extends Command<void> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: DeactivateMenuCategoryCommandInput,
  ) {
    super();
  }
}
