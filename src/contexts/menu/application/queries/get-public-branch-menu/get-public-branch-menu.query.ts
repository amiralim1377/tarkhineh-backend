import { Query } from '@nestjs/cqrs';
import type { PublicBranchMenuCategoryReadModel } from '../public-menu.read-model.js';

export interface GetPublicBranchMenuQueryInput {
  readonly organizationId: string;
  readonly branchId: string;
}

export interface GetPublicBranchMenuResult {
  readonly branchId: string;
  readonly categories: readonly PublicBranchMenuCategoryReadModel[];
}

export class GetPublicBranchMenuQuery extends Query<GetPublicBranchMenuResult> {
  constructor(public readonly input: GetPublicBranchMenuQueryInput) {
    super();
  }
}
