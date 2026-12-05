import { Query } from '@nestjs/cqrs';

import type {
  OffsetPaginationInput,
  PaginatedResult,
} from '../../../../../shared/application/pagination/contracts/pagination.contract.js';

import type { MenuCategoryStatus } from '../../../domain/types/menu-category-status.js';

import type { BranchMenuCategoryReadModel } from '../branch-menu-category.read-model.js';

export interface GetBranchMenuCategoriesQueryInput extends OffsetPaginationInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly branchId: string;

  readonly isVisible?: boolean;
  readonly categoryStatus?: MenuCategoryStatus;
  readonly search?: string;
}

export type GetBranchMenuCategoriesResult =
  PaginatedResult<BranchMenuCategoryReadModel>;

export class GetBranchMenuCategoriesQuery extends Query<GetBranchMenuCategoriesResult> {
  constructor(public readonly input: GetBranchMenuCategoriesQueryInput) {
    super();
  }
}
