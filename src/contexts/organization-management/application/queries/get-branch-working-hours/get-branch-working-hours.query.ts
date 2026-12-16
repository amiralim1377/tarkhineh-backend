import { Query } from '@nestjs/cqrs';
import type { BranchWorkingHoursReadModel } from '../branch-working-hours.read-model.js';

export interface GetBranchWorkingHoursQueryInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly branchId: string;
}

export class GetBranchWorkingHoursQuery extends Query<BranchWorkingHoursReadModel> {
  constructor(public readonly input: GetBranchWorkingHoursQueryInput) {
    super();
  }
}
