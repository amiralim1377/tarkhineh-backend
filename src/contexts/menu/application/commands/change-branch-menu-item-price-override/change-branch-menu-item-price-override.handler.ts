import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  LOGGER_PORT,
  type LoggerPort,
} from '../../../../../shared/application/ports/logger.port.js';
import {
  BRANCH_MENU_ITEM_PORT,
  type BranchMenuItemPort,
} from '../../ports/branch-menu-item.port.js';
import {
  BRANCH_MENU_ITEM_PRICE_OVERRIDE_AUTHORIZATION_PORT,
  type BranchMenuItemPriceOverrideAuthorizationPort,
} from '../../ports/branch-menu-item-price-override-authorization.port.js';
import { BranchMenuItemActorRequiredError } from '../../errors/branch-menu-item-actor-required.error.js';
import { BranchMenuItemForbiddenError } from '../../errors/branch-menu-item-forbidden.error.js';
import { BranchMenuItemNotFoundError } from '../../errors/branch-menu-item-not-found.error.js';
import { ChangeBranchMenuItemPriceOverrideCommand } from './change-branch-menu-item-price-override.command.js';

@CommandHandler(ChangeBranchMenuItemPriceOverrideCommand)
export class ChangeBranchMenuItemPriceOverrideHandler implements ICommandHandler<
  ChangeBranchMenuItemPriceOverrideCommand,
  void
> {
  constructor(
    @Inject(BRANCH_MENU_ITEM_PORT)
    private readonly branchMenuItemPort: BranchMenuItemPort,
    @Inject(BRANCH_MENU_ITEM_PRICE_OVERRIDE_AUTHORIZATION_PORT)
    private readonly branchMenuItemPriceOverrideAuthorizationPort: BranchMenuItemPriceOverrideAuthorizationPort,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(
    command: ChangeBranchMenuItemPriceOverrideCommand,
  ): Promise<void> {
    const actorUserId = command.actorUserId?.trim();

    const { organizationId, branchId, branchMenuItemId, priceOverrideInToman } =
      command.input;

    // 1. Validate actor.
    if (!actorUserId) {
      throw new BranchMenuItemActorRequiredError();
    }

    // 2. Check authorization.
    const isAuthorized =
      await this.branchMenuItemPriceOverrideAuthorizationPort.canChangeBranchMenuItemPriceOverride(
        {
          actorUserId,
          organizationId,
          branchId,
        },
      );

    if (!isAuthorized) {
      throw new BranchMenuItemForbiddenError();
    }

    // 3. Find BranchMenuItem in the specified Organization and Branch.
    const branchMenuItem = await this.branchMenuItemPort.findById(
      organizationId,
      branchId,
      branchMenuItemId,
    );

    if (!branchMenuItem) {
      throw new BranchMenuItemNotFoundError(
        organizationId,
        branchId,
        branchMenuItemId,
      );
    }

    // 4. Change BranchMenuItem price override.
    branchMenuItem.changePriceOverride(priceOverrideInToman);

    // 5. Persist updated BranchMenuItem.
    await this.branchMenuItemPort.update(branchMenuItem);

    // 6. Log successful price override change.
    this.logger.info('Branch menu item price override changed', {
      event: 'menu.branch_menu_item.price_override.changed',
      context: 'menu',
      branchMenuItemId: branchMenuItem.id,
      organizationId,
      branchId,
      menuItemId: branchMenuItem.menuItemId,
      priceOverrideInToman,
      actorUserId,
    });
  }
}
