import { Query } from '@nestjs/cqrs';
import type { BranchMembershipReadModel } from '../../read-models/branch-membership.read-model.js';

export interface GetBranchMemberByIdQueryInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly membershipId: string;
}

export class GetBranchMemberByIdQuery extends Query<BranchMembershipReadModel> {
  constructor(public readonly input: GetBranchMemberByIdQueryInput) {
    super();
  }
}
