import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  MENU_CATEGORY_PORT,
  type MenuCategoryPort,
} from '../../ports/menu-category.port.js';
import {
  MENU_CATEGORY_CREATION_AUTHORIZATION_PORT,
  type MenuCategoryCreationAuthorizationPort,
} from '../../ports/menu-category-creation-authorization.port.js';
import { MenuCategoryActorRequiredError } from '../../errors/menu-category-actor-required.error.js';
import { MenuCategoryForbiddenError } from '../../errors/menu-category-forbidden.error.js';
import {
  CreateMenuCategoryCommand,
  type CreateMenuCategoryResult,
} from './create-menu-category.command.js';
import { MenuCategory } from '../../../domain/entities/menu-category.js';

@CommandHandler(CreateMenuCategoryCommand)
export class CreateMenuCategoryHandler implements ICommandHandler<
  CreateMenuCategoryCommand,
  CreateMenuCategoryResult
> {
  constructor(
    @Inject(MENU_CATEGORY_PORT)
    private readonly menuCategoryPort: MenuCategoryPort,
    @Inject(MENU_CATEGORY_CREATION_AUTHORIZATION_PORT)
    private readonly menuCategoryCreationAuthorizationPort: MenuCategoryCreationAuthorizationPort,
  ) {}

  async execute(
    command: CreateMenuCategoryCommand,
  ): Promise<CreateMenuCategoryResult> {
    // Actor validation
    const actorUserId = command.actorUserId;

    if (!actorUserId?.trim()) {
      throw new MenuCategoryActorRequiredError();
    }

    // Authorization check
    const isAuthorized =
      await this.menuCategoryCreationAuthorizationPort.canCreateMenuCategory({
        actorUserId,
        organizationId: command.input.organizationId,
        ownerBranchId: command.input.ownerBranchId ?? null,
      });

    if (!isAuthorized) {
      throw new MenuCategoryForbiddenError();
    }

    // Entity creation
    const category = MenuCategory.create({
      organizationId: command.input.organizationId,
      ownerBranchId: command.input.ownerBranchId ?? null,
      nameFa: command.input.nameFa,
      nameEn: command.input.nameEn,
      descriptionFa: command.input.descriptionFa,
      descriptionEn: command.input.descriptionEn,
      imageId: command.input.imageId,
    });

    // Entity persistence
    await this.menuCategoryPort.save(category);

    // Result return
    return {
      menuCategoryId: category.id,
    };
  }
}
