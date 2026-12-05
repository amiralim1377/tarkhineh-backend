import { Command } from '@nestjs/cqrs';

export interface HideBranchMenuCategoryCommandInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchMenuCategoryId: string;
}

export class HideBranchMenuCategoryCommand extends Command<void> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: HideBranchMenuCategoryCommandInput,
  ) {
    super();
  }
}
