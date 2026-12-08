import { Command } from '@nestjs/cqrs';

export interface ChangeBranchMenuCategoryDisplayOrderCommandInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchMenuCategoryId: string;
  readonly displayOrder: number;
}

export class ChangeBranchMenuCategoryDisplayOrderCommand extends Command<void> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: ChangeBranchMenuCategoryDisplayOrderCommandInput,
  ) {
    super();
  }
}
