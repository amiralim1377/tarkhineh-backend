import { Command } from '@nestjs/cqrs';

export interface CreateBranchMenuCategoryCommandInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly menuCategoryId: string;
  readonly displayOrder: number;
}

export interface CreateBranchMenuCategoryResult {
  readonly branchMenuCategoryId: string;
}

export class CreateBranchMenuCategoryCommand extends Command<CreateBranchMenuCategoryResult> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: CreateBranchMenuCategoryCommandInput,
  ) {
    super();
  }
}
