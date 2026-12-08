import { Command } from '@nestjs/cqrs';

export interface ActivateBranchMenuItemCommandInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchMenuItemId: string;
}

export class ActivateBranchMenuItemCommand extends Command<void> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: ActivateBranchMenuItemCommandInput,
  ) {
    super();
  }
}
