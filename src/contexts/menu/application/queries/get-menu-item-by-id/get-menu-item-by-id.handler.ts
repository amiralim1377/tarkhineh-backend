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
import { MenuItemActorRequiredError } from '../../errors/menu-item-actor-required.error.js';
import { MenuItemForbiddenError } from '../../errors/menu-item-forbidden.error.js';
import { MenuItemNotFoundError } from '../../errors/menu-item-not-found.error.js';
import type { MenuItemReadModel } from '../menu-item.read-model.js';
import { GetMenuItemByIdQuery } from './get-menu-item-by-id.query.js';

@QueryHandler(GetMenuItemByIdQuery)
export class GetMenuItemByIdHandler implements IQueryHandler<
  GetMenuItemByIdQuery,
  MenuItemReadModel
> {
  constructor(
    @Inject(MENU_ITEM_READ_PORT)
    private readonly menuItemReadPort: MenuItemReadPort,
    @Inject(MENU_ITEM_READ_AUTHORIZATION_PORT)
    private readonly menuItemReadAuthorizationPort: MenuItemReadAuthorizationPort,
  ) {}

  async execute(query: GetMenuItemByIdQuery): Promise<MenuItemReadModel> {
    const actorUserId = query.input.actorUserId?.trim();
    const { organizationId, menuItemId } = query.input;

    // 1. Validate actor.
    if (!actorUserId) {
      throw new MenuItemActorRequiredError();
    }

    // 2. Retrieve menu item using persisted organization ownership.
    const menuItem = await this.menuItemReadPort.findById({
      organizationId,
      menuItemId,
    });

    if (!menuItem) {
      throw new MenuItemNotFoundError(organizationId, menuItemId);
    }

    // 3. Check authorization using persisted menu item ownership.
    const isAuthorized =
      await this.menuItemReadAuthorizationPort.canReadMenuItem({
        actorUserId,
        organizationId: menuItem.organizationId,
        ownerBranchId: menuItem.ownerBranchId,
      });

    if (!isAuthorized) {
      throw new MenuItemForbiddenError();
    }

    // 4. Return the read model.
    return menuItem;
  }
}
