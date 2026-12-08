import { Command } from '@nestjs/cqrs';

export interface RemoveBranchMenuItemCategoryCommandInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchMenuItemCategoryId: string;
}

export class RemoveBranchMenuItemCategoryCommand extends Command<void> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: RemoveBranchMenuItemCategoryCommandInput,
  ) {
    super();
  }
}
