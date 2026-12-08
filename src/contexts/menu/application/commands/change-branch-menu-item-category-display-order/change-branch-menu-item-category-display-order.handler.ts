import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  LOGGER_PORT,
  type LoggerPort,
} from '../../../../../shared/application/ports/logger.port.js';
import {
  BRANCH_MENU_ITEM_CATEGORY_PORT,
  type BranchMenuItemCategoryPort,
} from '../../ports/branch-menu-item-category.port.js';
import {
  BRANCH_MENU_ITEM_CATEGORY_DISPLAY_ORDER_AUTHORIZATION_PORT,
  type BranchMenuItemCategoryDisplayOrderAuthorizationPort,
} from '../../ports/branch-menu-item-category-display-order-authorization.port.js';
import { BranchMenuItemCategoryActorRequiredError } from '../../errors/branch-menu-item-category-actor-required.error.js';
import { BranchMenuItemCategoryForbiddenError } from '../../errors/branch-menu-item-category-forbidden.error.js';
import { BranchMenuItemCategoryNotFoundError } from '../../errors/branch-menu-item-category-not-found.error.js';
import { ChangeBranchMenuItemCategoryDisplayOrderCommand } from './change-branch-menu-item-category-display-order.command.js';

@CommandHandler(ChangeBranchMenuItemCategoryDisplayOrderCommand)
export class ChangeBranchMenuItemCategoryDisplayOrderHandler implements ICommandHandler<
  ChangeBranchMenuItemCategoryDisplayOrderCommand,
  void
> {
  constructor(
    @Inject(BRANCH_MENU_ITEM_CATEGORY_PORT)
    private readonly branchMenuItemCategoryPort: BranchMenuItemCategoryPort,
    @Inject(BRANCH_MENU_ITEM_CATEGORY_DISPLAY_ORDER_AUTHORIZATION_PORT)
    private readonly branchMenuItemCategoryDisplayOrderAuthorizationPort: BranchMenuItemCategoryDisplayOrderAuthorizationPort,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(
    command: ChangeBranchMenuItemCategoryDisplayOrderCommand,
  ): Promise<void> {
    const actorUserId = command.actorUserId?.trim();

    const { organizationId, branchId, branchMenuItemCategoryId, displayOrder } =
      command.input;

    // 1. Validate actor.
    if (!actorUserId) {
      throw new BranchMenuItemCategoryActorRequiredError();
    }

    // 2. Retrieve branch menu item category assignment.
    const assignment = await this.branchMenuItemCategoryPort.findById(
      organizationId,
      branchId,
      branchMenuItemCategoryId,
    );

    if (!assignment) {
      throw new BranchMenuItemCategoryNotFoundError(
        organizationId,
        branchId,
        branchMenuItemCategoryId,
      );
    }

    // 3. Check authorization using persisted ownership information.
    const isAuthorized =
      await this.branchMenuItemCategoryDisplayOrderAuthorizationPort.canManageBranchMenuItemCategoryDisplayOrder(
        {
          actorUserId,
          organizationId: assignment.organizationId,
          branchId: assignment.branchId,
        },
      );

    if (!isAuthorized) {
      throw new BranchMenuItemCategoryForbiddenError();
    }

    // 4. Execute domain behavior.
    assignment.changeDisplayOrder(displayOrder);

    // 5. Persist the updated assignment.
    await this.branchMenuItemCategoryPort.update(assignment);

    // 6. Log successful display order change.
    this.logger.info('Branch menu item category display order changed', {
      event: 'menu.branch_menu_item_category.display_order_changed',
      context: 'menu',
      branchMenuItemCategoryId: assignment.id,
      organizationId: assignment.organizationId,
      branchId: assignment.branchId,
      branchMenuItemId: assignment.branchMenuItemId,
      branchMenuCategoryId: assignment.branchMenuCategoryId,
      displayOrder: assignment.displayOrder,
      actorUserId,
    });
  }
}
