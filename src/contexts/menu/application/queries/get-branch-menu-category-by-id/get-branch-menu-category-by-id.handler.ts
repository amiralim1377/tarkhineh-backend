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
import { BranchMenuCategoryActorRequiredError } from '../../errors/branch-menu-category-actor-required.error.js';
import { BranchMenuCategoryForbiddenError } from '../../errors/branch-menu-category-forbidden.error.js';
import { BranchMenuCategoryNotFoundError } from '../../errors/branch-menu-category-not-found.error.js';
import {
  GetBranchMenuCategoryByIdQuery,
  type GetBranchMenuCategoryByIdResult,
} from './get-branch-menu-category-by-id.query.js';

@QueryHandler(GetBranchMenuCategoryByIdQuery)
export class GetBranchMenuCategoryByIdHandler implements IQueryHandler<
  GetBranchMenuCategoryByIdQuery,
  GetBranchMenuCategoryByIdResult
> {
  constructor(
    @Inject(BRANCH_MENU_CATEGORY_READ_PORT)
    private readonly branchMenuCategoryReadPort: BranchMenuCategoryReadPort,

    @Inject(BRANCH_MENU_CATEGORY_READ_AUTHORIZATION_PORT)
    private readonly branchMenuCategoryReadAuthorizationPort: BranchMenuCategoryReadAuthorizationPort,
  ) {}

  async execute(
    query: GetBranchMenuCategoryByIdQuery,
  ): Promise<GetBranchMenuCategoryByIdResult> {
    const actorUserId = query.input.actorUserId?.trim();

    const { organizationId, branchId, branchMenuCategoryId } = query.input;

    // 1. Validate actor.
    if (!actorUserId) {
      throw new BranchMenuCategoryActorRequiredError();
    }

    // 2. Retrieve branch menu category.
    const branchMenuCategory = await this.branchMenuCategoryReadPort.findById({
      organizationId,
      branchId,
      branchMenuCategoryId,
    });

    if (!branchMenuCategory) {
      throw new BranchMenuCategoryNotFoundError(
        organizationId,
        branchId,
        branchMenuCategoryId,
      );
    }

    // 3. Check authorization using persisted ownership information.
    const isAuthorized =
      await this.branchMenuCategoryReadAuthorizationPort.canReadBranchMenuCategory(
        {
          actorUserId,
          organizationId: branchMenuCategory.organizationId,
          branchId: branchMenuCategory.branchId,
        },
      );

    if (!isAuthorized) {
      throw new BranchMenuCategoryForbiddenError();
    }

    // 4. Return the requested read model.
    return branchMenuCategory;
  }
}
