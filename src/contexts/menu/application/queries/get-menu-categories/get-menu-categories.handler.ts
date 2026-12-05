import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import {
  MENU_CATEGORY_READ_PORT,
  type MenuCategoryReadPort,
} from '../../ports/menu-category-read.port.js';
import {
  MENU_CATEGORY_READ_AUTHORIZATION_PORT,
  type MenuCategoryReadAuthorizationPort,
} from '../../ports/menu-category-read-authorization.port.js';
import { PaginationProvider } from '../../../../../shared/application/pagination/pagination.provider.js';
import { MenuCategoryActorRequiredError } from '../../errors/menu-category-actor-required.error.js';
import { MenuCategoryForbiddenError } from '../../errors/menu-category-forbidden.error.js';
import {
  GetMenuCategoriesQuery,
  type GetMenuCategoriesResult,
} from './get-menu-categories.query.js';

@QueryHandler(GetMenuCategoriesQuery)
export class GetMenuCategoriesHandler implements IQueryHandler<
  GetMenuCategoriesQuery,
  GetMenuCategoriesResult
> {
  constructor(
    @Inject(MENU_CATEGORY_READ_PORT)
    private readonly menuCategoryReadPort: MenuCategoryReadPort,
    @Inject(MENU_CATEGORY_READ_AUTHORIZATION_PORT)
    private readonly menuCategoryReadAuthorizationPort: MenuCategoryReadAuthorizationPort,
    private readonly paginationProvider: PaginationProvider,
  ) {}

  async execute(
    query: GetMenuCategoriesQuery,
  ): Promise<GetMenuCategoriesResult> {
    const actorUserId = query.input.actorUserId?.trim();

    const { organizationId, ownerBranchId, status, search, page, pageSize } =
      query.input;

    // 1. Validate actor.
    if (!actorUserId) {
      throw new MenuCategoryActorRequiredError();
    }

    // 2. Check authorization for the requested ownership scope.
    const isAuthorized =
      await this.menuCategoryReadAuthorizationPort.canReadMenuCategories({
        actorUserId,
        organizationId,
        ownerBranchId,
      });

    if (!isAuthorized) {
      throw new MenuCategoryForbiddenError();
    }

    // 3. Resolve pagination input.
    const pagination = this.paginationProvider.resolveOffsetPagination({
      page,
      pageSize,
    });

    // 4. Retrieve the requested page from the read repository.
    const result = await this.menuCategoryReadPort.findPage({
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
