import { Query } from '@nestjs/cqrs';

import type { OffsetPaginationInput, PaginatedResult } from '../../../../../shared/application/pagination/contracts/pagination.contract.js';
import type { MenuCategoryStatus } from '../../../domain/types/menu-category-status.js';
import type { MenuCategoryReadModel } from '../menu-category.read-model.js';

export interface GetMenuCategoriesQueryInput extends OffsetPaginationInput {
  readonly actorUserId: string;
  readonly organizationId: string;

  readonly ownerBranchId?: string | null;
  readonly status?: MenuCategoryStatus;
  readonly search?: string;
}

export type GetMenuCategoriesResult = PaginatedResult<MenuCategoryReadModel>;

export class GetMenuCategoriesQuery extends Query<GetMenuCategoriesResult> {
  constructor(public readonly input: GetMenuCategoriesQueryInput) {
    super();
  }
}
