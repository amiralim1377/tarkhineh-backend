import { Query } from '@nestjs/cqrs';
import type {
  OffsetPaginationInput,
  PaginatedResult,
} from '../../../../../shared/application/pagination/contracts/pagination.contract.js';
import type { MembershipStatus } from '../../../domain/types/lifecycle-status.js';
import type { BranchMembershipReadModel } from '../../read-models/branch-membership.read-model.js';

export interface GetBranchMembersQueryInput extends OffsetPaginationInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly status?: MembershipStatus;
  readonly search?: string;
}

export type GetBranchMembersResult = PaginatedResult<BranchMembershipReadModel>;

export class GetBranchMembersQuery extends Query<GetBranchMembersResult> {
  constructor(public readonly input: GetBranchMembersQueryInput) {
    super();
  }
}
