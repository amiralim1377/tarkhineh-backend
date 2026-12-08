import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import {
  BRANCH_MENU_ITEM_READ_PORT,
  type BranchMenuItemReadPort,
} from '../../ports/branch-menu-item-read.port.js';
import {
  BRANCH_MENU_ITEM_READ_AUTHORIZATION_PORT,
  type BranchMenuItemReadAuthorizationPort,
} from '../../ports/branch-menu-item-read-authorization.port.js';
import { PaginationProvider } from '../../../../../shared/application/pagination/pagination.provider.js';
import { BranchMenuItemActorRequiredError } from '../../errors/branch-menu-item-actor-required.error.js';
import { BranchMenuItemForbiddenError } from '../../errors/branch-menu-item-forbidden.error.js';
import {
  GetBranchMenuItemsQuery,
  type GetBranchMenuItemsResult,
} from './get-branch-menu-items.query.js';

@QueryHandler(GetBranchMenuItemsQuery)
export class GetBranchMenuItemsHandler implements IQueryHandler<
  GetBranchMenuItemsQuery,
  GetBranchMenuItemsResult
> {
  constructor(
    @Inject(BRANCH_MENU_ITEM_READ_PORT)
    private readonly branchMenuItemReadPort: BranchMenuItemReadPort,
    @Inject(BRANCH_MENU_ITEM_READ_AUTHORIZATION_PORT)
    private readonly branchMenuItemReadAuthorizationPort: BranchMenuItemReadAuthorizationPort,
    private readonly paginationProvider: PaginationProvider,
  ) {}

  async execute(
    query: GetBranchMenuItemsQuery,
  ): Promise<GetBranchMenuItemsResult> {
    const actorUserId = query.input.actorUserId?.trim();

    const {
      organizationId,
      branchId,
      status,
      availability,
      search,
      page,
      pageSize,
    } = query.input;

    // 1. Validate actor.
    if (!actorUserId) {
      throw new BranchMenuItemActorRequiredError();
    }

    // 2. Check authorization for the requested branch.
    const isAuthorized =
      await this.branchMenuItemReadAuthorizationPort.canReadBranchMenuItem({
        actorUserId,
        organizationId,
        branchId,
      });

    if (!isAuthorized) {
      throw new BranchMenuItemForbiddenError();
    }

    // 3. Resolve pagination input.
    const pagination = this.paginationProvider.resolveOffsetPagination({
      page,
      pageSize,
    });

    // 4. Retrieve the requested page from the read repository.
    const result = await this.branchMenuItemReadPort.findPage({
      organizationId,
      branchId,
      ...(status === undefined ? {} : { status }),
      ...(availability === undefined ? {} : { availability }),
      ...(search === undefined ? {} : { search }),
      offset: pagination.offset,
      limit: pagination.pageSize,
    });

    // 5. Build the final paginated result.
    return this.paginationProvider.createPaginatedResult({
      items: result.items,
      totalItems: result.totalItems,
      pagination,
    });
  }
}
