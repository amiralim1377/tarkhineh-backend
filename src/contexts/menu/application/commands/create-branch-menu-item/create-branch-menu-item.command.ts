import { Command } from '@nestjs/cqrs';

export interface CreateBranchMenuItemCommandInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly menuItemId: string;
  readonly priceOverrideInToman?: number | null;
}

export interface CreateBranchMenuItemResult {
  readonly branchMenuItemId: string;
}

export class CreateBranchMenuItemCommand extends Command<CreateBranchMenuItemResult> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: CreateBranchMenuItemCommandInput,
  ) {
    super();
  }
}
