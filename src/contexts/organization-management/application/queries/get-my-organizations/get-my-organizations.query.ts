import { Query } from '@nestjs/cqrs';
import type {
  OffsetPaginationInput,
  PaginatedResult,
} from '../../../../../shared/application/pagination/contracts/pagination.contract.js';
import type { OrganizationStatus } from '../../../domain/types/lifecycle-status.js';
import type { OrganizationReadModel } from '../../read-models/organization.read-model.js';

export interface GetMyOrganizationsQueryInput extends OffsetPaginationInput {
  readonly actorUserId: string;
  readonly status?: OrganizationStatus;
  readonly search?: string;
}

export type GetMyOrganizationsResult = PaginatedResult<OrganizationReadModel>;

export class GetMyOrganizationsQuery extends Query<GetMyOrganizationsResult> {
  constructor(public readonly input: GetMyOrganizationsQueryInput) {
    super();
  }
}
