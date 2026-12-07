import { Query } from '@nestjs/cqrs';

import type {
  OffsetPaginationInput,
  PaginatedResult,
} from '../../../../../shared/application/pagination/contracts/pagination.contract.js';

import type { PublicBranchMenuItemReadModel } from '../public-menu.read-model.js';

export interface GetPublicBranchMenuCategoryItemsQueryInput
  extends OffsetPaginationInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchMenuCategoryId: string;
}

export type GetPublicBranchMenuCategoryItemsResult =
  PaginatedResult<PublicBranchMenuItemReadModel>;

export class GetPublicBranchMenuCategoryItemsQuery extends Query<GetPublicBranchMenuCategoryItemsResult> {
  constructor(
    public readonly input: GetPublicBranchMenuCategoryItemsQueryInput,
  ) {
    super();
  }
}
