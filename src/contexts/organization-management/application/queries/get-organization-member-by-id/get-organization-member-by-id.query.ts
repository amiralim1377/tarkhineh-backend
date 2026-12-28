import { Query } from '@nestjs/cqrs';
import type { OrganizationMembershipReadModel } from '../../read-models/organization-membership.read-model.js';

export interface GetOrganizationMemberByIdQueryInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly membershipId: string;
}

export class GetOrganizationMemberByIdQuery extends Query<OrganizationMembershipReadModel> {
  constructor(public readonly input: GetOrganizationMemberByIdQueryInput) {
    super();
  }
}
