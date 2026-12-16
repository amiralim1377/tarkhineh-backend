import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { PaginationProvider } from '../../../../../shared/application/pagination/pagination.provider.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import {
  ORGANIZATION_READ_PORT,
  type OrganizationReadPort,
} from '../../ports/organization-read.port.js';
import {
  GetMyOrganizationsQuery,
  type GetMyOrganizationsResult,
} from './get-my-organizations.query.js';

@QueryHandler(GetMyOrganizationsQuery)
export class GetMyOrganizationsHandler
  implements IQueryHandler<GetMyOrganizationsQuery, GetMyOrganizationsResult>
{
  constructor(
    @Inject(ORGANIZATION_READ_PORT)
    private readonly organizationReadPort: OrganizationReadPort,
    private readonly paginationProvider: PaginationProvider,
  ) {}

  async execute(
    query: GetMyOrganizationsQuery,
  ): Promise<GetMyOrganizationsResult> {
    const actorUserId = query.input.actorUserId.trim();

    if (!actorUserId) {
      throw new OrganizationActorRequiredError();
    }

    const pagination = this.paginationProvider.resolveOffsetPagination({
      page: query.input.page,
      pageSize: query.input.pageSize,
    });

    const result = await this.organizationReadPort.findPageForUser({
      userId: actorUserId,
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
