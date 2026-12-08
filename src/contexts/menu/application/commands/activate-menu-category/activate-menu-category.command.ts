import { Command } from '@nestjs/cqrs';

export interface ActivateMenuCategoryCommandInput {
  readonly organizationId: string;
  readonly menuCategoryId: string;
}

export class ActivateMenuCategoryCommand extends Command<void> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: ActivateMenuCategoryCommandInput,
  ) {
    super();
  }
}
