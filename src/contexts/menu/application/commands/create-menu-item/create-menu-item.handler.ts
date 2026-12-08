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
  MENU_ITEM_CREATION_AUTHORIZATION_PORT,
  type MenuItemCreationAuthorizationPort,
} from '../../ports/menu-item-creation-authorization.port.js';
import { MenuItemActorRequiredError } from '../../errors/menu-item-actor-required.error.js';
import { MenuItemForbiddenError } from '../../errors/menu-item-forbidden.error.js';
import { MenuItem } from '../../../domain/entities/menu-item.js';
import {
  CreateMenuItemCommand,
  type CreateMenuItemResult,
} from './create-menu-item.command.js';

@CommandHandler(CreateMenuItemCommand)
export class CreateMenuItemHandler implements ICommandHandler<
  CreateMenuItemCommand,
  CreateMenuItemResult
> {
  constructor(
    @Inject(MENU_ITEM_PORT)
    private readonly menuItemPort: MenuItemPort,
    @Inject(MENU_ITEM_CREATION_AUTHORIZATION_PORT)
    private readonly menuItemCreationAuthorizationPort: MenuItemCreationAuthorizationPort,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: CreateMenuItemCommand): Promise<CreateMenuItemResult> {
    const actorUserId = command.actorUserId?.trim();

    const {
      organizationId,
      ownerBranchId,
      nameFa,
      nameEn,
      descriptionFa,
      descriptionEn,
      imageId,
      basePriceInToman,
    } = command.input;

    // 1. Validate actor.
    if (!actorUserId) {
      throw new MenuItemActorRequiredError();
    }

    // 2. Check authorization.
    const isAuthorized =
      await this.menuItemCreationAuthorizationPort.canCreateMenuItem({
        actorUserId,
        organizationId,
        ownerBranchId: ownerBranchId ?? null,
      });

    if (!isAuthorized) {
      throw new MenuItemForbiddenError();
    }

    // 3. Create MenuItem domain entity.
    const menuItem = MenuItem.create({
      organizationId,
      ownerBranchId: ownerBranchId ?? null,
      nameFa,
      nameEn,
      descriptionFa,
      descriptionEn,
      imageId,
      basePriceInToman,
    });

    // 4. Persist MenuItem.
    await this.menuItemPort.save(menuItem);

    // 5. Log successful creation.
    this.logger.info('Menu item created', {
      event: 'menu.item.created',
      context: 'menu',
      menuItemId: menuItem.id,
      organizationId: menuItem.organizationId,
      ownerBranchId: menuItem.ownerBranchId,
      actorUserId,
    });

    // 6. Return result.
    return {
      menuItemId: menuItem.id,
    };
  }
}
