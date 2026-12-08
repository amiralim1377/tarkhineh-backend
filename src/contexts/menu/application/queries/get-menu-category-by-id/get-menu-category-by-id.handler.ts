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
import { MenuCategoryActorRequiredError } from '../../errors/menu-category-actor-required.error.js';
import { MenuCategoryForbiddenError } from '../../errors/menu-category-forbidden.error.js';
import { MenuCategoryNotFoundError } from '../../errors/menu-category-not-found.error.js';
import type { MenuCategoryReadModel } from '../menu-category.read-model.js';
import { GetMenuCategoryByIdQuery } from './get-menu-category-by-id.query.js';

@QueryHandler(GetMenuCategoryByIdQuery)
export class GetMenuCategoryByIdHandler implements IQueryHandler<
  GetMenuCategoryByIdQuery,
  MenuCategoryReadModel
> {
  constructor(
    @Inject(MENU_CATEGORY_READ_PORT)
    private readonly menuCategoryReadPort: MenuCategoryReadPort,
    @Inject(MENU_CATEGORY_READ_AUTHORIZATION_PORT)
    private readonly menuCategoryReadAuthorizationPort: MenuCategoryReadAuthorizationPort,
  ) {}

  async execute(
    query: GetMenuCategoryByIdQuery,
  ): Promise<MenuCategoryReadModel> {
    const actorUserId = query.input.actorUserId?.trim();
    const { organizationId, menuCategoryId } = query.input;

    // 1. Validate actor.
    if (!actorUserId) {
      throw new MenuCategoryActorRequiredError();
    }

    // 2. Retrieve category using persisted organization ownership.
    const category = await this.menuCategoryReadPort.findById({
      organizationId,
      menuCategoryId,
    });

    if (!category) {
      throw new MenuCategoryNotFoundError(organizationId, menuCategoryId);
    }

    // 3. Check authorization using persisted category ownership.
    const isAuthorized =
      await this.menuCategoryReadAuthorizationPort.canReadMenuCategory({
        actorUserId,
        organizationId: category.organizationId,
        ownerBranchId: category.ownerBranchId,
      });

    if (!isAuthorized) {
      throw new MenuCategoryForbiddenError();
    }

    // 4. Return the read model.
    return category;
  }
}
