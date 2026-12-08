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
  BRANCH_MENU_ITEM_CATEGORY_REMOVAL_AUTHORIZATION_PORT,
  type BranchMenuItemCategoryRemovalAuthorizationPort,
} from '../../ports/branch-menu-item-category-removal-authorization.port.js';
import { BranchMenuItemCategoryActorRequiredError } from '../../errors/branch-menu-item-category-actor-required.error.js';
import { BranchMenuItemCategoryForbiddenError } from '../../errors/branch-menu-item-category-forbidden.error.js';
import { BranchMenuItemCategoryNotFoundError } from '../../errors/branch-menu-item-category-not-found.error.js';
import { RemoveBranchMenuItemCategoryCommand } from './remove-branch-menu-item-category.command.js';

@CommandHandler(RemoveBranchMenuItemCategoryCommand)
export class RemoveBranchMenuItemCategoryHandler implements ICommandHandler<
  RemoveBranchMenuItemCategoryCommand,
  void
> {
  constructor(
    @Inject(BRANCH_MENU_ITEM_CATEGORY_PORT)
    private readonly branchMenuItemCategoryPort: BranchMenuItemCategoryPort,
    @Inject(BRANCH_MENU_ITEM_CATEGORY_REMOVAL_AUTHORIZATION_PORT)
    private readonly branchMenuItemCategoryRemovalAuthorizationPort: BranchMenuItemCategoryRemovalAuthorizationPort,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: RemoveBranchMenuItemCategoryCommand): Promise<void> {
    const actorUserId = command.actorUserId?.trim();

    const { organizationId, branchId, branchMenuItemCategoryId } =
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
      await this.branchMenuItemCategoryRemovalAuthorizationPort.canRemoveBranchMenuItemCategory(
        {
          actorUserId,
          organizationId: assignment.organizationId,
          branchId: assignment.branchId,
        },
      );

    if (!isAuthorized) {
      throw new BranchMenuItemCategoryForbiddenError();
    }

    // 4. Remove only the relationship.
    await this.branchMenuItemCategoryPort.delete(
      assignment.organizationId,
      assignment.branchId,
      assignment.id,
    );

    // 5. Log successful removal.
    this.logger.info('Branch menu item category assignment removed', {
      event: 'menu.branch_menu_item_category.removed',
      context: 'menu',
      branchMenuItemCategoryId: assignment.id,
      organizationId: assignment.organizationId,
      branchId: assignment.branchId,
      branchMenuItemId: assignment.branchMenuItemId,
      branchMenuCategoryId: assignment.branchMenuCategoryId,
      actorUserId,
    });
  }
}
