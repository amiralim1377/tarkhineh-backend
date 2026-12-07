import { Query } from '@nestjs/cqrs';
import type { BranchMenuItemReadModel } from '../branch-menu-item.read-model.js';

export interface GetBranchMenuItemByIdQueryInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchMenuItemId: string;
}

export type GetBranchMenuItemByIdResult = BranchMenuItemReadModel;

export class GetBranchMenuItemByIdQuery extends Query<GetBranchMenuItemByIdResult> {
  constructor(public readonly input: GetBranchMenuItemByIdQueryInput) {
    super();
  }
}
