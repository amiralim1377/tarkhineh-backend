import { Query } from '@nestjs/cqrs';

import type { MenuCategoryStatus } from '../../../domain/types/menu-category-status.js';
import type { MenuCategoryReadModel } from '../menu-category.read-model.js';

export interface GetMenuCategoriesQueryInput {
  readonly actorUserId: string;
  readonly organizationId: string;

  readonly ownerBranchId?: string | null;
  readonly status?: MenuCategoryStatus;
  readonly search?: string;

  readonly page?: number;
  readonly pageSize?: number;
}

export interface GetMenuCategoriesResult {
  readonly items: readonly MenuCategoryReadModel[];

  readonly pagination: {
    readonly page: number;
    readonly pageSize: number;
    readonly totalItems: number;
    readonly totalPages: number;
  };
}

export class GetMenuCategoriesQuery extends Query<GetMenuCategoriesResult> {
  constructor(public readonly input: GetMenuCategoriesQueryInput) {
    super();
  }
}
