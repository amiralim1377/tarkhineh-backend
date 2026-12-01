import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  LOGGER_PORT,
  type LoggerPort,
} from '../../../../../shared/application/ports/logger.port.js';
import {
  MENU_CATEGORY_PORT,
  type MenuCategoryPort,
} from '../../ports/menu-category.port.js';
import {
  MENU_CATEGORY_STATUS_AUTHORIZATION_PORT,
  type MenuCategoryStatusAuthorizationPort,
} from '../../ports/menu-category-status-authorization.port.js';
import { MenuCategoryActorRequiredError } from '../../errors/menu-category-actor-required.error.js';
import { MenuCategoryForbiddenError } from '../../errors/menu-category-forbidden.error.js';
import { MenuCategoryNotFoundError } from '../../errors/menu-category-not-found.error.js';
import { DeactivateMenuCategoryCommand } from './deactivate-menu-category.command.js';

@CommandHandler(DeactivateMenuCategoryCommand)
export class DeactivateMenuCategoryHandler implements ICommandHandler<
  DeactivateMenuCategoryCommand,
  void
> {
  constructor(
    @Inject(MENU_CATEGORY_PORT)
    private readonly menuCategoryPort: MenuCategoryPort,
    @Inject(MENU_CATEGORY_STATUS_AUTHORIZATION_PORT)
    private readonly menuCategoryStatusAuthorizationPort: MenuCategoryStatusAuthorizationPort,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: DeactivateMenuCategoryCommand): Promise<void> {
    const actorUserId = command.actorUserId?.trim();
    const { organizationId, menuCategoryId } = command.input;

    // 1. Validate actor.
    if (!actorUserId) {
      throw new MenuCategoryActorRequiredError();
    }

    // 2. Retrieve category within the organization.
    const category = await this.menuCategoryPort.findById(
      organizationId,
      menuCategoryId,
    );

    if (!category) {
      throw new MenuCategoryNotFoundError(organizationId, menuCategoryId);
    }

    // 3. Check authorization using persisted ownership information.
    const isAuthorized =
      await this.menuCategoryStatusAuthorizationPort.canManageMenuCategoryStatus(
        {
          actorUserId,
          organizationId: category.organizationId,
          ownerBranchId: category.ownerBranchId,
        },
      );

    if (!isAuthorized) {
      throw new MenuCategoryForbiddenError();
    }

    // 4. Execute domain behavior.
    // The domain entity prevents modification of archived categories.
    category.deactivate();

    // 5. Persist the updated category.
    await this.menuCategoryPort.update(category);

    // 6. Log successful deactivation.
    this.logger.info('Menu category deactivated', {
      event: 'menu.category.deactivated',
      context: 'menu',
      menuCategoryId: category.id,
      organizationId: category.organizationId,
      ownerBranchId: category.ownerBranchId,
      actorUserId,
    });
  }
}
