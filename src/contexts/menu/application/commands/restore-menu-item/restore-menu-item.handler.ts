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
  MENU_ITEM_RESTORE_AUTHORIZATION_PORT,
  type MenuItemRestoreAuthorizationPort,
} from '../../ports/menu-item-restore-authorization.port.js';

import { MenuItemActorRequiredError } from '../../errors/menu-item-actor-required.error.js';
import { MenuItemForbiddenError } from '../../errors/menu-item-forbidden.error.js';
import { MenuItemNotFoundError } from '../../errors/menu-item-not-found.error.js';

import { RestoreMenuItemCommand } from './restore-menu-item.command.js';

@CommandHandler(RestoreMenuItemCommand)
export class RestoreMenuItemHandler implements ICommandHandler<
  RestoreMenuItemCommand,
  void
> {
  constructor(
    @Inject(MENU_ITEM_PORT)
    private readonly menuItemPort: MenuItemPort,
    @Inject(MENU_ITEM_RESTORE_AUTHORIZATION_PORT)
    private readonly menuItemRestoreAuthorizationPort: MenuItemRestoreAuthorizationPort,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: RestoreMenuItemCommand): Promise<void> {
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
      await this.menuItemRestoreAuthorizationPort.canRestoreMenuItem({
        actorUserId,
        organizationId: menuItem.organizationId,
        ownerBranchId: menuItem.ownerBranchId,
      });

    if (!isAuthorized) {
      throw new MenuItemForbiddenError();
    }

    // 4. Apply domain restore.
    menuItem.restore();

    // 5. Persist restored menu item.
    await this.menuItemPort.update(menuItem);

    // 6. Log successful restore.
    this.logger.info('Menu item restored', {
      event: 'menu.item.restored',
      context: 'menu',
      menuItemId: menuItem.id,
      organizationId: menuItem.organizationId,
      ownerBranchId: menuItem.ownerBranchId,
      actorUserId,
    });
  }
}
