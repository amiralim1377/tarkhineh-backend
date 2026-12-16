import { Command } from '@nestjs/cqrs';

export interface RemoveBranchMemberResult {
  readonly branchMembershipId: string;
}

export class RemoveBranchMemberCommand extends Command<RemoveBranchMemberResult> {
  constructor(
    public readonly actorUserId: string,
    public readonly organizationId: string,
    public readonly branchId: string,
    public readonly membershipId: string,
  ) {
    super();
  }
}
