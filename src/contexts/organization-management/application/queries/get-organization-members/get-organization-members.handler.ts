import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { PaginationProvider } from '../../../../../shared/application/pagination/pagination.provider.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationMembersReadForbiddenError } from '../../errors/organization-members-read-forbidden.error.js';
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
import {
  GetOrganizationMembersQuery,
  type GetOrganizationMembersResult,
} from './get-organization-members.query.js';

@QueryHandler(GetOrganizationMembersQuery)
export class GetOrganizationMembersHandler
  implements
    IQueryHandler<GetOrganizationMembersQuery, GetOrganizationMembersResult>
{
  constructor(
    @Inject(ORGANIZATION_MEMBERSHIP_READ_PORT)
    private readonly membershipReadPort: OrganizationMembershipReadPort,
    @Inject(ORGANIZATION_LOOKUP_PORT)
    private readonly organizationLookup: OrganizationLookupPort,
    @Inject(ORGANIZATION_MEMBER_MANAGEMENT_AUTHORIZATION_PORT)
    private readonly memberManagementAuthorization: OrganizationMemberManagementAuthorizationPort,
    private readonly paginationProvider: PaginationProvider,
  ) {}

  async execute(
    query: GetOrganizationMembersQuery,
  ): Promise<GetOrganizationMembersResult> {
    const actorUserId = query.input.actorUserId.trim();
    const organizationId = query.input.organizationId.trim();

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

    const pagination = this.paginationProvider.resolveOffsetPagination({
      page: query.input.page,
      pageSize: query.input.pageSize,
    });

    const result = await this.membershipReadPort.findPage({
      organizationId,
      ...(query.input.status === undefined ? {} : { status: query.input.status }),
      ...(query.input.search === undefined ? {} : { search: query.input.search }),
      offset: pagination.offset,
      limit: pagination.pageSize,
    });

    return this.paginationProvider.createPaginatedResult({
      items: result.items,
      totalItems: result.totalItems,
      pagination,
    });
  }
}
