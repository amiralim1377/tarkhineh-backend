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
  BRANCH_MENU_ITEM_AVAILABILITY_AUTHORIZATION_PORT,
  type BranchMenuItemAvailabilityAuthorizationPort,
} from '../../ports/branch-menu-item-availability-authorization.port.js';
import { BranchMenuItemActorRequiredError } from '../../errors/branch-menu-item-actor-required.error.js';
import { BranchMenuItemForbiddenError } from '../../errors/branch-menu-item-forbidden.error.js';
import { BranchMenuItemNotFoundError } from '../../errors/branch-menu-item-not-found.error.js';
import { MarkBranchMenuItemUnavailableCommand } from './mark-branch-menu-item-unavailable.command.js';

@CommandHandler(MarkBranchMenuItemUnavailableCommand)
export class MarkBranchMenuItemUnavailableHandler implements ICommandHandler<
  MarkBranchMenuItemUnavailableCommand,
  void
> {
  constructor(
    @Inject(BRANCH_MENU_ITEM_PORT)
    private readonly branchMenuItemPort: BranchMenuItemPort,
    @Inject(BRANCH_MENU_ITEM_AVAILABILITY_AUTHORIZATION_PORT)
    private readonly branchMenuItemAvailabilityAuthorizationPort: BranchMenuItemAvailabilityAuthorizationPort,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: MarkBranchMenuItemUnavailableCommand): Promise<void> {
    const actorUserId = command.actorUserId?.trim();

    const { organizationId, branchId, branchMenuItemId } = command.input;

    // 1. Validate actor.
    if (!actorUserId) {
      throw new BranchMenuItemActorRequiredError();
    }

    // 2. Check authorization.
    const isAuthorized =
      await this.branchMenuItemAvailabilityAuthorizationPort.canManageBranchMenuItemAvailability(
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

    // 4. Mark BranchMenuItem as unavailable.
    branchMenuItem.markAsUnavailable();

    // 5. Persist updated BranchMenuItem.
    await this.branchMenuItemPort.update(branchMenuItem);

    // 6. Log successful availability change.
    this.logger.info('Branch menu item marked as unavailable', {
      event: 'menu.branch_menu_item.availability.changed',
      context: 'menu',
      branchMenuItemId: branchMenuItem.id,
      organizationId,
      branchId,
      menuItemId: branchMenuItem.menuItemId,
      availability: branchMenuItem.availability,
      actorUserId,
    });
  }
}
