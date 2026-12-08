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
  MENU_ITEM_BASE_PRICE_AUTHORIZATION_PORT,
  type MenuItemBasePriceAuthorizationPort,
} from '../../ports/menu-item-base-price-authorization.port.js';
import { MenuItemActorRequiredError } from '../../errors/menu-item-actor-required.error.js';
import { MenuItemForbiddenError } from '../../errors/menu-item-forbidden.error.js';
import { MenuItemNotFoundError } from '../../errors/menu-item-not-found.error.js';
import { ChangeMenuItemBasePriceCommand } from './change-menu-item-base-price.command.js';

@CommandHandler(ChangeMenuItemBasePriceCommand)
export class ChangeMenuItemBasePriceHandler implements ICommandHandler<
  ChangeMenuItemBasePriceCommand,
  void
> {
  constructor(
    @Inject(MENU_ITEM_PORT)
    private readonly menuItemPort: MenuItemPort,
    @Inject(MENU_ITEM_BASE_PRICE_AUTHORIZATION_PORT)
    private readonly menuItemBasePriceAuthorizationPort: MenuItemBasePriceAuthorizationPort,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: ChangeMenuItemBasePriceCommand): Promise<void> {
    const actorUserId = command.actorUserId?.trim();

    const { organizationId, menuItemId, basePriceInToman } = command.input;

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
      await this.menuItemBasePriceAuthorizationPort.canChangeMenuItemBasePrice({
        actorUserId,
        organizationId: menuItem.organizationId,
        ownerBranchId: menuItem.ownerBranchId,
      });

    if (!isAuthorized) {
      throw new MenuItemForbiddenError();
    }

    // 4. Apply domain behavior.
    menuItem.changeBasePrice(basePriceInToman);

    // 5. Persist updated menu item.
    await this.menuItemPort.update(menuItem);

    // 6. Log successful price change.
    this.logger.info('Menu item base price changed', {
      event: 'menu.item.base_price.changed',
      context: 'menu',
      menuItemId: menuItem.id,
      organizationId: menuItem.organizationId,
      ownerBranchId: menuItem.ownerBranchId,
      basePriceInToman,
      actorUserId,
    });
  }
}
