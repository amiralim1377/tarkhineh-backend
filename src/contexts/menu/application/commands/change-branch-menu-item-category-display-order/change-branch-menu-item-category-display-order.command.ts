import { Command } from '@nestjs/cqrs';

export interface ChangeBranchMenuItemCategoryDisplayOrderCommandInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchMenuItemCategoryId: string;
  readonly displayOrder: number;
}

export class ChangeBranchMenuItemCategoryDisplayOrderCommand extends Command<void> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: ChangeBranchMenuItemCategoryDisplayOrderCommandInput,
  ) {
    super();
  }
}
