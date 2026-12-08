import { Query } from '@nestjs/cqrs';
import type { BranchMenuCategoryReadModel } from '../branch-menu-category.read-model.js';

export interface GetBranchMenuCategoryByIdQueryInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchMenuCategoryId: string;
}

export type GetBranchMenuCategoryByIdResult = BranchMenuCategoryReadModel;

export class GetBranchMenuCategoryByIdQuery extends Query<GetBranchMenuCategoryByIdResult> {
  constructor(public readonly input: GetBranchMenuCategoryByIdQueryInput) {
    super();
  }
}
