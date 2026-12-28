import { Query } from '@nestjs/cqrs';
import type {
  OffsetPaginationInput,
  PaginatedResult,
} from '../../../../../shared/application/pagination/contracts/pagination.contract.js';
import type { MembershipStatus } from '../../../domain/types/lifecycle-status.js';
import type { OrganizationMembershipReadModel } from '../../read-models/organization-membership.read-model.js';

export interface GetOrganizationMembersQueryInput extends OffsetPaginationInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly status?: MembershipStatus;
  readonly search?: string;
}

export type GetOrganizationMembersResult =
  PaginatedResult<OrganizationMembershipReadModel>;

export class GetOrganizationMembersQuery extends Query<GetOrganizationMembersResult> {
  constructor(public readonly input: GetOrganizationMembersQueryInput) {
    super();
  }
}
