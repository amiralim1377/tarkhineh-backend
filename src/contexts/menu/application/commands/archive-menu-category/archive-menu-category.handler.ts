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
  MENU_CATEGORY_ARCHIVE_AUTHORIZATION_PORT,
  type MenuCategoryArchiveAuthorizationPort,
} from '../../ports/menu-category-archive-authorization.port.js';
import { MenuCategoryActorRequiredError } from '../../errors/menu-category-actor-required.error.js';
import { MenuCategoryForbiddenError } from '../../errors/menu-category-forbidden.error.js';
import { MenuCategoryNotFoundError } from '../../errors/menu-category-not-found.error.js';
import { ArchiveMenuCategoryCommand } from './archive-menu-category.command.js';

@CommandHandler(ArchiveMenuCategoryCommand)
export class ArchiveMenuCategoryHandler implements ICommandHandler<
  ArchiveMenuCategoryCommand,
  void
> {
  constructor(
    @Inject(MENU_CATEGORY_PORT)
    private readonly menuCategoryPort: MenuCategoryPort,
    @Inject(MENU_CATEGORY_ARCHIVE_AUTHORIZATION_PORT)
    private readonly menuCategoryArchiveAuthorizationPort: MenuCategoryArchiveAuthorizationPort,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: ArchiveMenuCategoryCommand): Promise<void> {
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
      await this.menuCategoryArchiveAuthorizationPort.canArchiveMenuCategory({
        actorUserId,
        organizationId: category.organizationId,
        ownerBranchId: category.ownerBranchId,
      });

    if (!isAuthorized) {
      throw new MenuCategoryForbiddenError();
    }

    // 4. Execute domain behavior.
    // The domain entity enforces archive rules and handles
    // repeated archive operations as an idempotent operation.
    category.archive();

    // 5. Persist the updated category.
    await this.menuCategoryPort.update(category);

    // 6. Log successful archiving.
    this.logger.info('Menu category archived', {
      event: 'menu.category.archived',
      context: 'menu',
      menuCategoryId: category.id,
      organizationId: category.organizationId,
      ownerBranchId: category.ownerBranchId,
      actorUserId,
    });
  }
}
