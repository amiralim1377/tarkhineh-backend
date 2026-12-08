import { Command } from '@nestjs/cqrs';

export interface CreateBranchMenuItemCategoryCommandInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchMenuItemId: string;
  readonly branchMenuCategoryId: string;
  readonly displayOrder: number;
}

export interface CreateBranchMenuItemCategoryResult {
  readonly branchMenuItemCategoryId: string;
}

export class CreateBranchMenuItemCategoryCommand extends Command<CreateBranchMenuItemCategoryResult> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: CreateBranchMenuItemCategoryCommandInput,
  ) {
    super();
  }
}
