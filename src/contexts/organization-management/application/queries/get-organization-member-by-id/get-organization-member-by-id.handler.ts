import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationMembersReadForbiddenError } from '../../errors/organization-members-read-forbidden.error.js';
import { OrganizationMembershipNotFoundError } from '../../errors/organization-membership-not-found.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import {
  ORGANIZATION_LOOKUP_PORT,
  type OrganizationLookupPort,
} from '../../ports/organization-lookup.port.js';
import {
  ORGANIZATION_MEMBER_MANAGEMENT_AUTHORIZATION_PORT,
  type OrganizationMemberManagementAuthorizationPort,
} from '../../ports/organization-member-management-authorization.port.js';
import {
  ORGANIZATION_MEMBERSHIP_READ_PORT,
  type OrganizationMembershipReadPort,
} from '../../ports/organization-membership-read.port.js';
import type { OrganizationMembershipReadModel } from '../../read-models/organization-membership.read-model.js';
import { GetOrganizationMemberByIdQuery } from './get-organization-member-by-id.query.js';

@QueryHandler(GetOrganizationMemberByIdQuery)
export class GetOrganizationMemberByIdHandler implements IQueryHandler<
  GetOrganizationMemberByIdQuery,
  OrganizationMembershipReadModel
> {
  constructor(
    @Inject(ORGANIZATION_MEMBERSHIP_READ_PORT)
    private readonly membershipReadPort: OrganizationMembershipReadPort,
    @Inject(ORGANIZATION_LOOKUP_PORT)
    private readonly organizationLookup: OrganizationLookupPort,
    @Inject(ORGANIZATION_MEMBER_MANAGEMENT_AUTHORIZATION_PORT)
    private readonly memberManagementAuthorization: OrganizationMemberManagementAuthorizationPort,
  ) {}

  async execute(
    query: GetOrganizationMemberByIdQuery,
  ): Promise<OrganizationMembershipReadModel> {
    const actorUserId = query.input.actorUserId.trim();
    const organizationId = query.input.organizationId.trim();
    const membershipId = query.input.membershipId.trim();

    if (!actorUserId) {
      throw new OrganizationActorRequiredError();
    }

    const organizationStatus =
      await this.organizationLookup.findStatusById(organizationId);

    if (organizationStatus === null) {
      throw new OrganizationNotFoundError(organizationId);
    }

    const isAuthorized =
      await this.memberManagementAuthorization.canReadOrganizationMembers({
        actorUserId,
        organizationId,
      });

    if (!isAuthorized) {
      throw new OrganizationMembersReadForbiddenError();
    }

    const membership = await this.membershipReadPort.findById(
      organizationId,
      membershipId,
    );

    if (!membership) {
      throw new OrganizationMembershipNotFoundError(
        organizationId,
        membershipId,
      );
    }

    return membership;
  }
}
