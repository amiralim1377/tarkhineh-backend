import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import {
  BRANCH_MENU_CATEGORY_READ_PORT,
  type BranchMenuCategoryReadPort,
} from '../../ports/branch-menu-category-read.port.js';
import {
  BRANCH_MENU_CATEGORY_READ_AUTHORIZATION_PORT,
  type BranchMenuCategoryReadAuthorizationPort,
} from '../../ports/branch-menu-category-read-authorization.port.js';
import { PaginationProvider } from '../../../../../shared/application/pagination/pagination.provider.js';
import { BranchMenuCategoryActorRequiredError } from '../../errors/branch-menu-category-actor-required.error.js';
import { BranchMenuCategoryForbiddenError } from '../../errors/branch-menu-category-forbidden.error.js';
import {
  GetBranchMenuCategoriesQuery,
  type GetBranchMenuCategoriesResult,
} from './get-branch-menu-categories.query.js';

@QueryHandler(GetBranchMenuCategoriesQuery)
export class GetBranchMenuCategoriesHandler implements IQueryHandler<
  GetBranchMenuCategoriesQuery,
  GetBranchMenuCategoriesResult
> {
  constructor(
    @Inject(BRANCH_MENU_CATEGORY_READ_PORT)
    private readonly branchMenuCategoryReadPort: BranchMenuCategoryReadPort,
    @Inject(BRANCH_MENU_CATEGORY_READ_AUTHORIZATION_PORT)
    private readonly branchMenuCategoryReadAuthorizationPort: BranchMenuCategoryReadAuthorizationPort,
    private readonly paginationProvider: PaginationProvider,
  ) {}

  async execute(
    query: GetBranchMenuCategoriesQuery,
  ): Promise<GetBranchMenuCategoriesResult> {
    const actorUserId = query.input.actorUserId?.trim();

    const {
      organizationId,
      branchId,
      isVisible,
      categoryStatus,
      search,
      page,
      pageSize,
    } = query.input;

    // 1. Validate actor.
    if (!actorUserId) {
      throw new BranchMenuCategoryActorRequiredError();
    }

    // 2. Check authorization for the requested branch.
    const isAuthorized =
      await this.branchMenuCategoryReadAuthorizationPort.canReadBranchMenuCategories(
        {
          actorUserId,
          organizationId,
          branchId,
        },
      );

    if (!isAuthorized) {
      throw new BranchMenuCategoryForbiddenError();
    }

    // 3. Resolve pagination input.
    const pagination = this.paginationProvider.resolveOffsetPagination({
      page,
      pageSize,
    });

    // 4. Retrieve the requested page from the read repository.
    const result = await this.branchMenuCategoryReadPort.findPage({
      organizationId,
      branchId,
      ...(isVisible === undefined ? {} : { isVisible }),
      ...(categoryStatus === undefined ? {} : { categoryStatus }),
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
