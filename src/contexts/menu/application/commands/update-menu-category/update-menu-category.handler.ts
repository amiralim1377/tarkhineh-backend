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
  MENU_CATEGORY_UPDATE_AUTHORIZATION_PORT,
  type MenuCategoryUpdateAuthorizationPort,
} from '../../ports/menu-category-update-authorization.port.js';
import { MenuCategoryActorRequiredError } from '../../errors/menu-category-actor-required.error.js';
import { MenuCategoryForbiddenError } from '../../errors/menu-category-forbidden.error.js';
import { MenuCategoryNotFoundError } from '../../errors/menu-category-not-found.error.js';
import { UpdateMenuCategoryCommand } from './update-menu-category.command.js';

@CommandHandler(UpdateMenuCategoryCommand)
export class UpdateMenuCategoryHandler implements ICommandHandler<
  UpdateMenuCategoryCommand,
  void
> {
  constructor(
    @Inject(MENU_CATEGORY_PORT)
    private readonly menuCategoryPort: MenuCategoryPort,
    @Inject(MENU_CATEGORY_UPDATE_AUTHORIZATION_PORT)
    private readonly menuCategoryUpdateAuthorizationPort: MenuCategoryUpdateAuthorizationPort,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: UpdateMenuCategoryCommand): Promise<void> {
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
      await this.menuCategoryUpdateAuthorizationPort.canUpdateMenuCategory({
        actorUserId,
        organizationId: category.organizationId,
        ownerBranchId: category.ownerBranchId,
      });

    if (!isAuthorized) {
      throw new MenuCategoryForbiddenError();
    }

    // 4. Apply domain update.
    category.update({
      nameFa: command.input.nameFa,
      nameEn: command.input.nameEn,
      descriptionFa: command.input.descriptionFa,
      descriptionEn: command.input.descriptionEn,
      imageId: command.input.imageId,
    });

    // 5. Persist updated category.
    await this.menuCategoryPort.update(category);

    // 6. Log successful update.
    this.logger.info('Menu category updated', {
      event: 'menu.category.updated',
      context: 'menu',
      menuCategoryId: category.id,
      organizationId: category.organizationId,
      ownerBranchId: category.ownerBranchId,
      actorUserId,
    });
  }
}
