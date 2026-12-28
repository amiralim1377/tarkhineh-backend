import { Query } from '@nestjs/cqrs';
import type { OrganizationReadModel } from '../../read-models/organization.read-model.js';

export interface GetOrganizationByIdQueryInput {
  readonly actorUserId: string;
  readonly organizationId: string;
}

export class GetOrganizationByIdQuery extends Query<OrganizationReadModel> {
  constructor(public readonly input: GetOrganizationByIdQueryInput) {
    super();
  }
}
