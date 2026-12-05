import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import {
  MENU_ITEM_READ_PORT,
  type MenuItemReadPort,
} from '../../ports/menu-item-read.port.js';
import {
  MENU_ITEM_READ_AUTHORIZATION_PORT,
  type MenuItemReadAuthorizationPort,
} from '../../ports/menu-item-read-authorization.port.js';
import { PaginationProvider } from '../../../../../shared/application/pagination/pagination.provider.js';
import { MenuItemActorRequiredError } from '../../errors/menu-item-actor-required.error.js';
import { MenuItemForbiddenError } from '../../errors/menu-item-forbidden.error.js';
import {
  GetMenuItemsQuery,
  type GetMenuItemsResult,
} from './get-menu-items.query.js';

@QueryHandler(GetMenuItemsQuery)
export class GetMenuItemsHandler implements IQueryHandler<
  GetMenuItemsQuery,
  GetMenuItemsResult
> {
  constructor(
    @Inject(MENU_ITEM_READ_PORT)
    private readonly menuItemReadPort: MenuItemReadPort,
    @Inject(MENU_ITEM_READ_AUTHORIZATION_PORT)
    private readonly menuItemReadAuthorizationPort: MenuItemReadAuthorizationPort,
    private readonly paginationProvider: PaginationProvider,
  ) {}

  async execute(query: GetMenuItemsQuery): Promise<GetMenuItemsResult> {
    const actorUserId = query.input.actorUserId?.trim();

    const { organizationId, ownerBranchId, status, search, page, pageSize } =
      query.input;

    // 1. Validate actor.
    if (!actorUserId) {
      throw new MenuItemActorRequiredError();
    }

    // 2. Check authorization for the requested ownership scope.
    const isAuthorized =
      await this.menuItemReadAuthorizationPort.canReadMenuItems({
        actorUserId,
        organizationId,
        ownerBranchId,
      });

    if (!isAuthorized) {
      throw new MenuItemForbiddenError();
    }

    // 3. Resolve pagination input.
    const pagination = this.paginationProvider.resolveOffsetPagination({
      page,
      pageSize,
    });

    // 4. Retrieve the requested page from the read repository.
    const result = await this.menuItemReadPort.findPage({
      organizationId,
      ...(ownerBranchId === undefined ? {} : { ownerBranchId }),
      ...(status === undefined ? {} : { status }),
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
