import { Command } from '@nestjs/cqrs';

export interface MarkBranchMenuItemUnavailableCommandInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchMenuItemId: string;
}

export class MarkBranchMenuItemUnavailableCommand extends Command<void> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: MarkBranchMenuItemUnavailableCommandInput,
  ) {
    super();
  }
}
