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
  BRANCH_MENU_CATEGORY_VISIBILITY_AUTHORIZATION_PORT,
  type BranchMenuCategoryVisibilityAuthorizationPort,
} from '../../ports/branch-menu-category-visibility-authorization.port.js';
import { BranchMenuCategoryActorRequiredError } from '../../errors/branch-menu-category-actor-required.error.js';
import { BranchMenuCategoryForbiddenError } from '../../errors/branch-menu-category-forbidden.error.js';
import { BranchMenuCategoryNotFoundError } from '../../errors/branch-menu-category-not-found.error.js';
import { HideBranchMenuCategoryCommand } from './hide-branch-menu-category.command.js';

@CommandHandler(HideBranchMenuCategoryCommand)
export class HideBranchMenuCategoryHandler implements ICommandHandler<
  HideBranchMenuCategoryCommand,
  void
> {
  constructor(
    @Inject(BRANCH_MENU_CATEGORY_PORT)
    private readonly branchMenuCategoryPort: BranchMenuCategoryPort,
    @Inject(BRANCH_MENU_CATEGORY_VISIBILITY_AUTHORIZATION_PORT)
    private readonly branchMenuCategoryVisibilityAuthorizationPort: BranchMenuCategoryVisibilityAuthorizationPort,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: HideBranchMenuCategoryCommand): Promise<void> {
    const actorUserId = command.actorUserId?.trim();

    const { organizationId, branchId, branchMenuCategoryId } = command.input;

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
      await this.branchMenuCategoryVisibilityAuthorizationPort.canManageBranchMenuCategoryVisibility(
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
    branchMenuCategory.hide();

    // 5. Persist the updated branch menu category.
    await this.branchMenuCategoryPort.update(branchMenuCategory);

    // 6. Log successful visibility change.
    this.logger.info('Branch menu category hidden', {
      event: 'menu.branch_menu_category.hidden',
      context: 'menu',
      branchMenuCategoryId: branchMenuCategory.id,
      organizationId: branchMenuCategory.organizationId,
      branchId: branchMenuCategory.branchId,
      menuCategoryId: branchMenuCategory.menuCategoryId,
      actorUserId,
    });
  }
}
