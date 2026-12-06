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
  MENU_ITEM_PORT,
  type MenuItemPort,
} from '../../ports/menu-item.port.js';
import {
  BRANCH_MENU_ITEM_ASSIGNMENT_AUTHORIZATION_PORT,
  type BranchMenuItemAssignmentAuthorizationPort,
} from '../../ports/branch-menu-item-assignment-authorization.port.js';
import { BranchMenuItem } from '../../../domain/entities/branch-menu-item.js';
import { BranchMenuItemActorRequiredError } from '../../errors/branch-menu-item-actor-required.error.js';
import { BranchMenuItemForbiddenError } from '../../errors/branch-menu-item-forbidden.error.js';
import { BranchMenuItemAlreadyAssignedError } from '../../errors/branch-menu-item-already-assigned.error.js';
import { BranchMenuItemSourceMenuItemNotActiveError } from '../../errors/branch-menu-item-source-menu-item-not-active.error.js';
import { BranchMenuItemSourceBranchMismatchError } from '../../errors/branch-menu-item-source-branch-mismatch.error.js';
import { MenuItemNotFoundError } from '../../errors/menu-item-not-found.error.js';

import {
  CreateBranchMenuItemCommand,
  type CreateBranchMenuItemResult,
} from './create-branch-menu-item.command.js';

@CommandHandler(CreateBranchMenuItemCommand)
export class CreateBranchMenuItemHandler implements ICommandHandler<
  CreateBranchMenuItemCommand,
  CreateBranchMenuItemResult
> {
  constructor(
    @Inject(BRANCH_MENU_ITEM_PORT)
    private readonly branchMenuItemPort: BranchMenuItemPort,
    @Inject(MENU_ITEM_PORT)
    private readonly menuItemPort: MenuItemPort,
    @Inject(BRANCH_MENU_ITEM_ASSIGNMENT_AUTHORIZATION_PORT)
    private readonly branchMenuItemAssignmentAuthorizationPort: BranchMenuItemAssignmentAuthorizationPort,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(
    command: CreateBranchMenuItemCommand,
  ): Promise<CreateBranchMenuItemResult> {
    const actorUserId = command.actorUserId?.trim();

    const { organizationId, branchId, menuItemId, priceOverrideInToman } =
      command.input;

    // 1. Validate actor.
    if (!actorUserId) {
      throw new BranchMenuItemActorRequiredError();
    }

    // 2. Check assignment authorization.
    const isAuthorized =
      await this.branchMenuItemAssignmentAuthorizationPort.canAssignBranchMenuItem(
        {
          actorUserId,
          organizationId,
          branchId,
        },
      );

    if (!isAuthorized) {
      throw new BranchMenuItemForbiddenError();
    }

    // 3. Find source MenuItem.
    const menuItem = await this.menuItemPort.findById(
      organizationId,
      menuItemId,
    );

    if (!menuItem) {
      throw new MenuItemNotFoundError(organizationId, menuItemId);
    }

    // 4. Validate source MenuItem status.
    // Only ACTIVE menu items can be assigned to a branch.
    if (!menuItem.isActive()) {
      throw new BranchMenuItemSourceMenuItemNotActiveError(
        menuItemId,
        menuItem.status,
      );
    }

    // 5. Validate source MenuItem ownership.
    // Organization-owned items can be assigned to any branch.
    // Branch-owned items can only be assigned to their owner branch.
    if (
      menuItem.ownerBranchId !== null &&
      menuItem.ownerBranchId !== branchId
    ) {
      throw new BranchMenuItemSourceBranchMismatchError(
        menuItemId,
        menuItem.ownerBranchId,
        branchId,
      );
    }

    // 6. Check whether the MenuItem is already assigned.
    const existingAssignment =
      await this.branchMenuItemPort.findByBranchAndMenuItem(
        organizationId,
        branchId,
        menuItemId,
      );

    if (existingAssignment) {
      throw new BranchMenuItemAlreadyAssignedError(
        organizationId,
        branchId,
        menuItemId,
      );
    }

    // 7. Create BranchMenuItem domain entity.
    const branchMenuItem = BranchMenuItem.create({
      organizationId,
      branchId,
      menuItemId,
      priceOverrideInToman: priceOverrideInToman ?? null,
    });

    // 8. Persist BranchMenuItem.
    await this.branchMenuItemPort.save(branchMenuItem);

    // 9. Log successful assignment.
    this.logger.info('Menu item assigned to branch', {
      event: 'menu.branch_menu_item.assigned',
      context: 'menu',
      branchMenuItemId: branchMenuItem.id,
      organizationId,
      branchId,
      menuItemId,
      actorUserId,
    });

    // 10. Return result.
    return {
      branchMenuItemId: branchMenuItem.id,
    };
  }
}
