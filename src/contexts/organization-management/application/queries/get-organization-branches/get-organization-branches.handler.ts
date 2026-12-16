import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { PaginationProvider } from '../../../../../shared/application/pagination/pagination.provider.js';
import { BranchReadForbiddenError } from '../../errors/branch-read-forbidden.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import {
  BRANCH_READ_AUTHORIZATION_PORT,
  type BranchReadAuthorizationPort,
} from '../../ports/branch-read-authorization.port.js';
import {
  BRANCH_READ_PORT,
  type BranchReadPort,
} from '../../ports/branch-read.port.js';
import {
  ORGANIZATION_LOOKUP_PORT,
  type OrganizationLookupPort,
} from '../../ports/organization-lookup.port.js';
import {
  GetOrganizationBranchesQuery,
  type GetOrganizationBranchesResult,
} from './get-organization-branches.query.js';

@QueryHandler(GetOrganizationBranchesQuery)
export class GetOrganizationBranchesHandler
  implements
    IQueryHandler<GetOrganizationBranchesQuery, GetOrganizationBranchesResult>
{
  constructor(
    @Inject(BRANCH_READ_PORT)
    private readonly branchReadPort: BranchReadPort,
    @Inject(ORGANIZATION_LOOKUP_PORT)
    private readonly organizationLookup: OrganizationLookupPort,
    @Inject(BRANCH_READ_AUTHORIZATION_PORT)
    private readonly branchReadAuthorization: BranchReadAuthorizationPort,
    private readonly paginationProvider: PaginationProvider,
  ) {}

  async execute(
    query: GetOrganizationBranchesQuery,
  ): Promise<GetOrganizationBranchesResult> {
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

    const isAuthorized = await this.branchReadAuthorization.canReadBranches({
      actorUserId,
      organizationId,
    });

    if (!isAuthorized) {
      throw new BranchReadForbiddenError();
    }

    const pagination = this.paginationProvider.resolveOffsetPagination({
      page: query.input.page,
      pageSize: query.input.pageSize,
    });

    const result = await this.branchReadPort.findPage({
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
