import { Command } from '@nestjs/cqrs';

export interface SuspendBranchMemberResult {
  readonly branchMembershipId: string;
}

export class SuspendBranchMemberCommand extends Command<SuspendBranchMemberResult> {
  constructor(
    public readonly actorUserId: string,
    public readonly organizationId: string,
    public readonly branchId: string,
    public readonly membershipId: string,
  ) {
    super();
  }
}
