import { Command } from '@nestjs/cqrs';

export interface ActivateBranchMemberResult {
  readonly branchMembershipId: string;
}

export class ActivateBranchMemberCommand extends Command<ActivateBranchMemberResult> {
  constructor(
    public readonly actorUserId: string,
    public readonly organizationId: string,
    public readonly branchId: string,
    public readonly membershipId: string,
  ) {
    super();
  }
}
