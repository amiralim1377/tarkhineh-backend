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

    // TODO: Inject MenuCategoryCreationAuthorizationPort.
  ) {}

  async execute(
    command: CreateMenuCategoryCommand,
  ): Promise<CreateMenuCategoryResult> {
    // 1. Validate the actor identity.
    // The actorUserId must be provided by the trusted authentication context.
    const actorUserId = command.actorUserId;

    if (!actorUserId?.trim()) {
      throw new MenuCategoryActorRequiredError();
    }

    // 2. Authorize the actor to create a menu category
    // within the requested organization and ownership scope.
    // If ownerBranchId is provided, verify the actor's permission
    // to create categories for that branch.

    // 3. Create the domain entity.
    // Pass the requested ownership information to MenuCategory.create().
    // Let the domain entity enforce its own business invariants.

    // 4. Persist the entity.
    // Save the newly created category using menuCategoryPort.save().

    // 5. Return the result.
    // Return the newly created category ID as menuCategoryId.

    throw new Error('Not implemented yet');
  }
}
