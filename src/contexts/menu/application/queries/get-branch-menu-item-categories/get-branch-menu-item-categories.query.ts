import { Query } from '@nestjs/cqrs';
import type {
  OffsetPaginationInput,
  PaginatedResult,
} from '../../../../../shared/application/pagination/contracts/pagination.contract.js';
import type { BranchMenuItemCategoryReadModel } from '../branch-menu-item-category.read-model.js';

export interface GetBranchMenuItemCategoriesQueryInput extends OffsetPaginationInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchMenuCategoryId: string;
}

export type GetBranchMenuItemCategoriesResult =
  PaginatedResult<BranchMenuItemCategoryReadModel>;

export class GetBranchMenuItemCategoriesQuery extends Query<GetBranchMenuItemCategoriesResult> {
  constructor(public readonly input: GetBranchMenuItemCategoriesQueryInput) {
    super();
  }
}
