import { Command } from '@nestjs/cqrs';

export interface ShowBranchMenuCategoryCommandInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchMenuCategoryId: string;
}

export class ShowBranchMenuCategoryCommand extends Command<void> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: ShowBranchMenuCategoryCommandInput,
  ) {
    super();
  }
}
