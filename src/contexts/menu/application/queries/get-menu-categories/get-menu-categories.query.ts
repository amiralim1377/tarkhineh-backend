import { Query } from '@nestjs/cqrs';

import type { MenuCategoryStatus } from '../../../domain/types/menu-category-status.js';
import type { MenuCategoryReadModel } from '../menu-category.read-model.js';
import type { PaginatedResult } from '../../../../shared/application/pagination/contracts/pagination.contract.js';

export interface GetMenuCategoriesQueryInput {
  readonly actorUserId: string;
  readonly organizationId: string;

  readonly ownerBranchId?: string | null;
  readonly status?: MenuCategoryStatus;
  readonly search?: string;

  readonly page?: number;
  readonly pageSize?: number;
}

export type GetMenuCategoriesResult = PaginatedResult<MenuCategoryReadModel>;

export class GetMenuCategoriesQuery extends Query<GetMenuCategoriesResult> {
  constructor(public readonly input: GetMenuCategoriesQueryInput) {
    super();
  }
}
