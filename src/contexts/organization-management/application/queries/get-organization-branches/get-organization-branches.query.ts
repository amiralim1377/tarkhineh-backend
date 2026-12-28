import { Query } from '@nestjs/cqrs';
import type {
  OffsetPaginationInput,
  PaginatedResult,
} from '../../../../../shared/application/pagination/contracts/pagination.contract.js';
import type { BranchStatus } from '../../../domain/types/lifecycle-status.js';
import type { BranchReadModel } from '../../read-models/branch.read-model.js';

export interface GetOrganizationBranchesQueryInput extends OffsetPaginationInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly status?: BranchStatus;
  readonly search?: string;
}

export type GetOrganizationBranchesResult = PaginatedResult<BranchReadModel>;

export class GetOrganizationBranchesQuery extends Query<GetOrganizationBranchesResult> {
  constructor(public readonly input: GetOrganizationBranchesQueryInput) {
    super();
  }
}
