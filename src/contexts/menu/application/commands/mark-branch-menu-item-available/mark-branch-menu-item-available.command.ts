import { Command } from '@nestjs/cqrs';

export interface MarkBranchMenuItemAvailableCommandInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchMenuItemId: string;
}

export class MarkBranchMenuItemAvailableCommand extends Command<void> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: MarkBranchMenuItemAvailableCommandInput,
  ) {
    super();
  }
}
