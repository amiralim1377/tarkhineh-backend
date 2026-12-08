import { Query } from '@nestjs/cqrs';
import type {
  OffsetPaginationInput,
  PaginatedResult,
} from '../../../../../shared/application/pagination/contracts/pagination.contract.js';
import type { BranchMenuItemStatus } from '../../../domain/types/branch-menu-item-status.js';
import type { BranchMenuItemAvailability } from '../../../domain/types/branch-menu-item-availability.js';
import type { BranchMenuItemReadModel } from '../branch-menu-item.read-model.js';

export interface GetBranchMenuItemsQueryInput extends OffsetPaginationInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly branchId: string;

  readonly status?: BranchMenuItemStatus;
  readonly availability?: BranchMenuItemAvailability;
  readonly search?: string;
}

export type GetBranchMenuItemsResult = PaginatedResult<BranchMenuItemReadModel>;

export class GetBranchMenuItemsQuery extends Query<GetBranchMenuItemsResult> {
  constructor(public readonly input: GetBranchMenuItemsQueryInput) {
    super();
  }
}
