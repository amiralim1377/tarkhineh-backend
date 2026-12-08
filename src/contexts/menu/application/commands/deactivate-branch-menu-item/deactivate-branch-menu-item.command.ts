import { Command } from '@nestjs/cqrs';

export interface DeactivateBranchMenuItemCommandInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchMenuItemId: string;
}

export class DeactivateBranchMenuItemCommand extends Command<void> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: DeactivateBranchMenuItemCommandInput,
  ) {
    super();
  }
}
