import { Command } from '@nestjs/cqrs';

export interface ChangeBranchMenuItemPriceOverrideCommandInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchMenuItemId: string;
  readonly priceOverrideInToman: number;
}

export class ChangeBranchMenuItemPriceOverrideCommand extends Command<void> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: ChangeBranchMenuItemPriceOverrideCommandInput,
  ) {
    super();
  }
}
