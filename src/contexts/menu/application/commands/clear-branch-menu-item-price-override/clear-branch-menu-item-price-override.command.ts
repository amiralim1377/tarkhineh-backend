import { Command } from '@nestjs/cqrs';

export interface ClearBranchMenuItemPriceOverrideCommandInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchMenuItemId: string;
}

export class ClearBranchMenuItemPriceOverrideCommand extends Command<void> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: ClearBranchMenuItemPriceOverrideCommandInput,
  ) {
    super();
  }
}
