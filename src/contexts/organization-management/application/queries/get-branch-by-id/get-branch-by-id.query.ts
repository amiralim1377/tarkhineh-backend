import { Query } from '@nestjs/cqrs';
import type { BranchReadModel } from '../../read-models/branch.read-model.js';

export interface GetBranchByIdQueryInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly branchId: string;
}

export class GetBranchByIdQuery extends Query<BranchReadModel> {
  constructor(public readonly input: GetBranchByIdQueryInput) {
    super();
  }
}
