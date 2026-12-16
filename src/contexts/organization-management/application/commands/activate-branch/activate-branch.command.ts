import { Command } from '@nestjs/cqrs';

export interface ActivateBranchResult {
  readonly branchId: string;
}

export class ActivateBranchCommand extends Command<ActivateBranchResult> {
  constructor(
    public readonly actorUserId: string,
    public readonly organizationId: string,
    public readonly branchId: string,
  ) {
    super();
  }
}
