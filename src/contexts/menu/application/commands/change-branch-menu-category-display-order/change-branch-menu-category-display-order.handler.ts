import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  LOGGER_PORT,
  type LoggerPort,
} from '../../../../../shared/application/ports/logger.port.js';
import {
  BRANCH_MENU_CATEGORY_PORT,
  type BranchMenuCategoryPort,
} from '../../ports/branch-menu-category.port.js';
import {
  BRANCH_MENU_CATEGORY_UPDATE_AUTHORIZATION_PORT,
  type BranchMenuCategoryUpdateAuthorizationPort,
} from '../../ports/branch-menu-category-update-authorization.port.js';
import { BranchMenuCategoryActorRequiredError } from '../../errors/branch-menu-category-actor-required.error.js';
import { BranchMenuCategoryForbiddenError } from '../../errors/branch-menu-category-forbidden.error.js';
import { BranchMenuCategoryNotFoundError } from '../../errors/branch-menu-category-not-found.error.js';
import { ChangeBranchMenuCategoryDisplayOrderCommand } from './change-branch-menu-category-display-order.command.js';

@CommandHandler(ChangeBranchMenuCategoryDisplayOrderCommand)
export class ChangeBranchMenuCategoryDisplayOrderHandler implements ICommandHandler<
  ChangeBranchMenuCategoryDisplayOrderCommand,
  void
> {
  constructor(
    @Inject(BRANCH_MENU_CATEGORY_PORT)
    private readonly branchMenuCategoryPort: BranchMenuCategoryPort,
    @Inject(BRANCH_MENU_CATEGORY_UPDATE_AUTHORIZATION_PORT)
    private readonly branchMenuCategoryUpdateAuthorizationPort: BranchMenuCategoryUpdateAuthorizationPort,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(
    command: ChangeBranchMenuCategoryDisplayOrderCommand,
  ): Promise<void> {
    const actorUserId = command.actorUserId?.trim();

    const { organizationId, branchId, branchMenuCategoryId, displayOrder } =
      command.input;

    // 1. Validate actor.
    if (!actorUserId) {
      throw new BranchMenuCategoryActorRequiredError();
    }

    // 2. Retrieve branch menu category.
    const branchMenuCategory = await this.branchMenuCategoryPort.findById(
      organizationId,
      branchId,
      branchMenuCategoryId,
    );

    if (!branchMenuCategory) {
      throw new BranchMenuCategoryNotFoundError(
        organizationId,
        branchId,
        branchMenuCategoryId,
      );
    }

    // 3. Check authorization using persisted ownership information.
    const isAuthorized =
      await this.branchMenuCategoryUpdateAuthorizationPort.canChangeBranchMenuCategoryDisplayOrder(
        {
          actorUserId,
          organizationId: branchMenuCategory.organizationId,
          branchId: branchMenuCategory.branchId,
        },
      );

    if (!isAuthorized) {
      throw new BranchMenuCategoryForbiddenError();
    }

    // 4. Execute domain behavior.
    branchMenuCategory.changeDisplayOrder(displayOrder);

    // 5. Persist the updated branch menu category.
    await this.branchMenuCategoryPort.update(branchMenuCategory);

    // 6. Log successful display order change.
    this.logger.info('Branch menu category display order changed', {
      event: 'menu.branch_menu_category.display_order_changed',
      context: 'menu',
      branchMenuCategoryId: branchMenuCategory.id,
      organizationId: branchMenuCategory.organizationId,
      branchId: branchMenuCategory.branchId,
      menuCategoryId: branchMenuCategory.menuCategoryId,
      displayOrder: branchMenuCategory.displayOrder,
      actorUserId,
    });
  }
}
