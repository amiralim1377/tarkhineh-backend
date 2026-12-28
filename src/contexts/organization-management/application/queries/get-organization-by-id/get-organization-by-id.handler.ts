import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import { OrganizationReadForbiddenError } from '../../errors/organization-read-forbidden.error.js';
import {
  ORGANIZATION_READ_AUTHORIZATION_PORT,
  type OrganizationReadAuthorizationPort,
} from '../../ports/organization-read-authorization.port.js';
import {
  ORGANIZATION_READ_PORT,
  type OrganizationReadPort,
} from '../../ports/organization-read.port.js';
import type { OrganizationReadModel } from '../../read-models/organization.read-model.js';
import { GetOrganizationByIdQuery } from './get-organization-by-id.query.js';

@QueryHandler(GetOrganizationByIdQuery)
export class GetOrganizationByIdHandler implements IQueryHandler<
  GetOrganizationByIdQuery,
  OrganizationReadModel
> {
  constructor(
    @Inject(ORGANIZATION_READ_PORT)
    private readonly organizationReadPort: OrganizationReadPort,
    @Inject(ORGANIZATION_READ_AUTHORIZATION_PORT)
    private readonly organizationReadAuthorization: OrganizationReadAuthorizationPort,
  ) {}

  async execute(
    query: GetOrganizationByIdQuery,
  ): Promise<OrganizationReadModel> {
    const actorUserId = query.input.actorUserId.trim();
    const organizationId = query.input.organizationId.trim();

    if (!actorUserId) {
      throw new OrganizationActorRequiredError();
    }

    const organization =
      await this.organizationReadPort.findById(organizationId);

    if (!organization) {
      throw new OrganizationNotFoundError(organizationId);
    }

    const isAuthorized =
      await this.organizationReadAuthorization.canReadOrganization({
        actorUserId,
        organizationId,
      });

    if (!isAuthorized && organization.ownerUserId !== actorUserId) {
      throw new OrganizationReadForbiddenError();
    }

    return organization;
  }
}
