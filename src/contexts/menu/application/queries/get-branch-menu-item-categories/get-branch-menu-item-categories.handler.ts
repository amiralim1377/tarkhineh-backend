import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';

import {
  BRANCH_MENU_ITEM_CATEGORY_READ_PORT,
  type BranchMenuItemCategoryReadPort,
} from '../../ports/branch-menu-item-category-read.port.js';

import {
  BRANCH_MENU_ITEM_READ_AUTHORIZATION_PORT,
  type BranchMenuItemReadAuthorizationPort,
} from '../../ports/branch-menu-item-read-authorization.port.js';

import {
  BRANCH_MENU_CATEGORY_PORT,
  type BranchMenuCategoryPort,
} from '../../ports/branch-menu-category.port.js';

import { PaginationProvider } from '../../../../../shared/application/pagination/pagination.provider.js';

import { BranchMenuItemCategoryActorRequiredError } from '../../errors/branch-menu-item-category-actor-required.error.js';
import { BranchMenuItemCategoryForbiddenError } from '../../errors/branch-menu-item-category-forbidden.error.js';
import { BranchMenuCategoryNotFoundError } from '../../errors/branch-menu-category-not-found.error.js';

import {
  GetBranchMenuItemCategoriesQuery,
  type GetBranchMenuItemCategoriesResult,
} from './get-branch-menu-item-categories.query.js';

@QueryHandler(GetBranchMenuItemCategoriesQuery)
export class GetBranchMenuItemCategoriesHandler implements IQueryHandler<
  GetBranchMenuItemCategoriesQuery,
  GetBranchMenuItemCategoriesResult
> {
  constructor(
    @Inject(BRANCH_MENU_ITEM_CATEGORY_READ_PORT)
    private readonly branchMenuItemCategoryReadPort: BranchMenuItemCategoryReadPort,
    @Inject(BRANCH_MENU_ITEM_READ_AUTHORIZATION_PORT)
    private readonly branchMenuItemReadAuthorizationPort: BranchMenuItemReadAuthorizationPort,
    @Inject(BRANCH_MENU_CATEGORY_PORT)
    private readonly branchMenuCategoryPort: BranchMenuCategoryPort,
    private readonly paginationProvider: PaginationProvider,
  ) {}

  async execute(
    query: GetBranchMenuItemCategoriesQuery,
  ): Promise<GetBranchMenuItemCategoriesResult> {
    const actorUserId = query.input.actorUserId?.trim();

    const { organizationId, branchId, branchMenuCategoryId, page, pageSize } =
      query.input;

    // 1. Validate actor.
    if (!actorUserId) {
      throw new BranchMenuItemCategoryActorRequiredError();
    }

    // 2. Check authorization for reading branch menu items.
    const isAuthorized =
      await this.branchMenuItemReadAuthorizationPort.canReadBranchMenuItem({
        actorUserId,
        organizationId,
        branchId,
      });

    if (!isAuthorized) {
      throw new BranchMenuItemCategoryForbiddenError();
    }

    // 3. Verify that the requested branch menu category exists.
    const branchMenuCategory = await this.branchMenuCategoryPort.findById(
      organizationId,
      branchId,
      branchMenuCategoryId,
    );

    if (!branchMenuCategory) {
      throw new BranchMenuCategoryNotFoundError(
        organizationId,
        branchId,
        branchMenuCategoryId,
      );
    }

    // 4. Resolve pagination input.
    const pagination = this.paginationProvider.resolveOffsetPagination({
      page,
      pageSize,
    });

    // 5. Retrieve the requested page from the read repository.
    const result = await this.branchMenuItemCategoryReadPort.findPage({
      organizationId,
      branchId,
      branchMenuCategoryId,
      offset: pagination.offset,
      limit: pagination.pageSize,
    });

    // 6. Build the final paginated result.
    return this.paginationProvider.createPaginatedResult({
      items: result.items,
      totalItems: result.totalItems,
      pagination,
    });
  }
}
