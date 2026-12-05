import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  LOGGER_PORT,
  type LoggerPort,
} from '../../../../../shared/application/ports/logger.port.js';
import {
  MENU_ITEM_PORT,
  type MenuItemPort,
} from '../../ports/menu-item.port.js';
import {
  MENU_ITEM_STATUS_AUTHORIZATION_PORT,
  type MenuItemStatusAuthorizationPort,
} from '../../ports/menu-item-status-authorization.port.js';
import { MenuItemActorRequiredError } from '../../errors/menu-item-actor-required.error.js';
import { MenuItemForbiddenError } from '../../errors/menu-item-forbidden.error.js';
import { MenuItemNotFoundError } from '../../errors/menu-item-not-found.error.js';
import { ActivateMenuItemCommand } from './activate-menu-item.command.js';

@CommandHandler(ActivateMenuItemCommand)
export class ActivateMenuItemHandler implements ICommandHandler<
  ActivateMenuItemCommand,
  void
> {
  constructor(
    @Inject(MENU_ITEM_PORT)
    private readonly menuItemPort: MenuItemPort,
    @Inject(MENU_ITEM_STATUS_AUTHORIZATION_PORT)
    private readonly menuItemStatusAuthorizationPort: MenuItemStatusAuthorizationPort,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: ActivateMenuItemCommand): Promise<void> {
    const actorUserId = command.actorUserId?.trim();
    const { organizationId, menuItemId } = command.input;

    // 1. Validate actor.
    if (!actorUserId) {
      throw new MenuItemActorRequiredError();
    }

    // 2. Retrieve menu item within the organization.
    const menuItem = await this.menuItemPort.findById(
      organizationId,
      menuItemId,
    );

    if (!menuItem) {
      throw new MenuItemNotFoundError(organizationId, menuItemId);
    }

    // 3. Check authorization using persisted ownership information.
    const isAuthorized =
      await this.menuItemStatusAuthorizationPort.canManageMenuItemStatus({
        actorUserId,
        organizationId: menuItem.organizationId,
        ownerBranchId: menuItem.ownerBranchId,
      });

    if (!isAuthorized) {
      throw new MenuItemForbiddenError();
    }

    // 4. Execute domain behavior.
    // The domain entity prevents activation of archived menu items.
    menuItem.activate();

    // 5. Persist the updated menu item.
    await this.menuItemPort.update(menuItem);

    // 6. Log successful activation.
    this.logger.info('Menu item activated', {
      event: 'menu.item.activated',
      context: 'menu',
      menuItemId: menuItem.id,
      organizationId: menuItem.organizationId,
      ownerBranchId: menuItem.ownerBranchId,
      actorUserId,
    });
  }
}
