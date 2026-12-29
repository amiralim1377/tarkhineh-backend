import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { PaginationProvider } from '../../../../../shared/application/pagination/pagination.provider.js';
import { BranchMembersReadForbiddenError } from '../../errors/branch-members-read-forbidden.error.js';
import { BranchNotFoundError } from '../../errors/branch-not-found.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import {
  BRANCH_MEMBER_MANAGEMENT_AUTHORIZATION_PORT,
  type BranchMemberManagementAuthorizationPort,
} from '../../ports/branch-member-management-authorization.port.js';
import {
  BRANCH_MEMBERSHIP_READ_PORT,
  type BranchMembershipReadPort,
} from '../../ports/branch-membership-read.port.js';
import {
  BRANCH_REPOSITORY_PORT,
  type BranchRepository,
} from '../../ports/branch-repository.port.js';
import {
  ORGANIZATION_LOOKUP_PORT,
  type OrganizationLookupPort,
} from '../../ports/organization-lookup.port.js';
import {
  GetBranchMembersQuery,
  type GetBranchMembersResult,
} from './get-branch-members.query.js';

@QueryHandler(GetBranchMembersQuery)
export class GetBranchMembersHandler implements IQueryHandler<
  GetBranchMembersQuery,
  GetBranchMembersResult
> {
  constructor(
    @Inject(BRANCH_MEMBERSHIP_READ_PORT)
    private readonly branchMembershipReadPort: BranchMembershipReadPort,
    @Inject(BRANCH_REPOSITORY_PORT)
    private readonly branchRepository: BranchRepository,
    @Inject(ORGANIZATION_LOOKUP_PORT)
    private readonly organizationLookup: OrganizationLookupPort,
    @Inject(BRANCH_MEMBER_MANAGEMENT_AUTHORIZATION_PORT)
    private readonly branchMemberManagementAuthorization: BranchMemberManagementAuthorizationPort,
    private readonly paginationProvider: PaginationProvider,
  ) {}

  async execute(query: GetBranchMembersQuery): Promise<GetBranchMembersResult> {
    const actorUserId = query.input.actorUserId.trim();
    const organizationId = query.input.organizationId.trim();
    const branchId = query.input.branchId.trim();

    if (!actorUserId) {
      throw new OrganizationActorRequiredError();
    }

    const organizationStatus =
      await this.organizationLookup.findStatusById(organizationId);

    if (organizationStatus === null) {
      throw new OrganizationNotFoundError(organizationId);
    }

    const isAuthorized =
      await this.branchMemberManagementAuthorization.canReadBranchMembers({
        actorUserId,
        organizationId,
        branchId,
      });

    if (!isAuthorized) {
      throw new BranchMembersReadForbiddenError();
    }

    const branch = await this.branchRepository.findById(
      organizationId,
      branchId,
    );

    if (!branch) {
      throw new BranchNotFoundError(organizationId, branchId);
    }

    const pagination = this.paginationProvider.resolveOffsetPagination({
      page: query.input.page,
      pageSize: query.input.pageSize,
    });

    const result = await this.branchMembershipReadPort.findPage({
      organizationId,
      branchId,
      ...(query.input.status === undefined
        ? {}
        : { status: query.input.status }),
      ...(query.input.search === undefined
        ? {}
        : { search: query.input.search }),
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
