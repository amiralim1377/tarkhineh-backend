import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';

import {
  MENU_CATEGORY_PORT,
  type MenuCategoryPort,
} from '../../ports/menu-category.port.js';

import {
  CreateMenuCategoryCommand,
  type CreateMenuCategoryResult,
} from './create-menu-category.command.js';
import { MenuCategoryActorRequiredError } from '../../errors/menu-category-actor-required.error.js';

@CommandHandler(CreateMenuCategoryCommand)
export class CreateMenuCategoryHandler implements ICommandHandler<
  CreateMenuCategoryCommand,
  CreateMenuCategoryResult
> {
  constructor(
    @Inject(MENU_CATEGORY_PORT)
    private readonly menuCategoryPort: MenuCategoryPort,

    // TODO: Inject the appropriate authorization application service or port.
  ) {}

  async execute(
    command: CreateMenuCategoryCommand,
  ): Promise<CreateMenuCategoryResult> {
    // 1. Validate the actor.
    // Ensure actorUserId is present and comes from the trusted authentication context.
    const actorUserId = command.actorUserId;

    if (!actorUserId) {
      throw new MenuCategoryActorRequiredError();
    }
    // 2. Check authorization.
    // Verify that the actor has permission to create menu categories
    // within the specified organization.
    let authorize;

    // 3. Create the domain entity.
    // Use MenuCategory.create() with the data provided in command.input.
    // Let the domain entity enforce its own business invariants.

    // 4. Persist the entity.
    // Save the newly created category using menuCategoryPort.save().

    // 5. Return the result.
    // Return the newly created category ID as menuCategoryId.

    throw new Error('Not implemented yet');
  }
}
