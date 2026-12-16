import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { PaginationProvider } from '../../../../../shared/application/pagination/pagination.provider.js';
import { MembershipInvitationReadForbiddenError } from '../../errors/membership-invitation-read-forbidden.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import {
  MEMBERSHIP_INVITATION_AUTHORIZATION_PORT,
  type MembershipInvitationAuthorizationPort,
} from '../../ports/membership-invitation-authorization.port.js';
import {
  MEMBERSHIP_INVITATION_READ_PORT,
  type MembershipInvitationReadPort,
} from '../../ports/membership-invitation-read.port.js';
import {
  ORGANIZATION_LOOKUP_PORT,
  type OrganizationLookupPort,
} from '../../ports/organization-lookup.port.js';
import {
  GetMembershipInvitationsQuery,
  type GetMembershipInvitationsResult,
} from './get-membership-invitations.query.js';

@QueryHandler(GetMembershipInvitationsQuery)
export class GetMembershipInvitationsHandler
  implements
    IQueryHandler<GetMembershipInvitationsQuery, GetMembershipInvitationsResult>
{
  constructor(
    @Inject(MEMBERSHIP_INVITATION_READ_PORT)
    private readonly invitationReadPort: MembershipInvitationReadPort,
    @Inject(ORGANIZATION_LOOKUP_PORT)
    private readonly organizationLookup: OrganizationLookupPort,
    @Inject(MEMBERSHIP_INVITATION_AUTHORIZATION_PORT)
    private readonly invitationAuthorization: MembershipInvitationAuthorizationPort,
    private readonly paginationProvider: PaginationProvider,
  ) {}

  async execute(
    query: GetMembershipInvitationsQuery,
  ): Promise<GetMembershipInvitationsResult> {
    const actorUserId = query.input.actorUserId.trim();
    const organizationId = query.input.organizationId.trim();
    const branchId = query.input.branchId?.trim() || undefined;

    if (!actorUserId) {
      throw new OrganizationActorRequiredError();
    }

    const organizationStatus =
      await this.organizationLookup.findStatusById(organizationId);

    if (organizationStatus === null) {
      throw new OrganizationNotFoundError(organizationId);
    }

    const isAuthorized =
      await this.invitationAuthorization.canReadMembershipInvitations(
        branchId === undefined
          ? {
              actorUserId,
              organizationId,
            }
          : {
              actorUserId,
              organizationId,
              branchId,
            },
      );

    if (!isAuthorized) {
      throw new MembershipInvitationReadForbiddenError();
    }

    const pagination = this.paginationProvider.resolveOffsetPagination({
      page: query.input.page,
      pageSize: query.input.pageSize,
    });

    const result = await this.invitationReadPort.findPage({
      organizationId,
      ...(branchId === undefined ? {} : { branchId }),
      ...(query.input.scope === undefined ? {} : { scope: query.input.scope }),
      ...(query.input.status === undefined ? {} : { status: query.input.status }),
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
