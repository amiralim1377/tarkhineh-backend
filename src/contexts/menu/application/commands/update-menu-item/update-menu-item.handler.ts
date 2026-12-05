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
  MENU_ITEM_UPDATE_AUTHORIZATION_PORT,
  type MenuItemUpdateAuthorizationPort,
} from '../../ports/menu-item-update-authorization.port.js';
import { MenuItemActorRequiredError } from '../../errors/menu-item-actor-required.error.js';
import { MenuItemForbiddenError } from '../../errors/menu-item-forbidden.error.js';
import { MenuItemNotFoundError } from '../../errors/menu-item-not-found.error.js';
import { UpdateMenuItemCommand } from './update-menu-item.command.js';

@CommandHandler(UpdateMenuItemCommand)
export class UpdateMenuItemHandler implements ICommandHandler<
  UpdateMenuItemCommand,
  void
> {
  constructor(
    @Inject(MENU_ITEM_PORT)
    private readonly menuItemPort: MenuItemPort,
    @Inject(MENU_ITEM_UPDATE_AUTHORIZATION_PORT)
    private readonly menuItemUpdateAuthorizationPort: MenuItemUpdateAuthorizationPort,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: UpdateMenuItemCommand): Promise<void> {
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
      await this.menuItemUpdateAuthorizationPort.canUpdateMenuItem({
        actorUserId,
        organizationId: menuItem.organizationId,
        ownerBranchId: menuItem.ownerBranchId,
      });

    if (!isAuthorized) {
      throw new MenuItemForbiddenError();
    }

    // 4. Apply domain update.
    menuItem.update({
      nameFa: command.input.nameFa,
      nameEn: command.input.nameEn,
      descriptionFa: command.input.descriptionFa,
      descriptionEn: command.input.descriptionEn,
      imageId: command.input.imageId,
    });

    // 5. Persist updated menu item.
    await this.menuItemPort.update(menuItem);

    // 6. Log successful update.
    this.logger.info('Menu item updated', {
      event: 'menu.item.updated',
      context: 'menu',
      menuItemId: menuItem.id,
      organizationId: menuItem.organizationId,
      ownerBranchId: menuItem.ownerBranchId,
      actorUserId,
    });
  }
}
