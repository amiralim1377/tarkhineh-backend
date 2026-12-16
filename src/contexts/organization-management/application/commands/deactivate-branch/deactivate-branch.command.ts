import { Command } from '@nestjs/cqrs';

export interface DeactivateBranchResult {
  readonly branchId: string;
}

export class DeactivateBranchCommand extends Command<DeactivateBranchResult> {
  constructor(
    public readonly actorUserId: string,
    public readonly organizationId: string,
    public readonly branchId: string,
  ) {
    super();
  }
}
