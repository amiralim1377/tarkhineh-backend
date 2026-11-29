import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';

import {
  MENU_CATEGORY_PORT,
  type MenuCategoryPort,
} from '../../ports/menu-category.port.js';

import { UpdateMenuCategoryCommand } from './update-menu-category.command.js';

@CommandHandler(UpdateMenuCategoryCommand)
export class UpdateMenuCategoryHandler implements ICommandHandler<
  UpdateMenuCategoryCommand,
  void
> {
  constructor(
    @Inject(MENU_CATEGORY_PORT)
    private readonly menuCategoryPort: MenuCategoryPort,

    // TODO: Inject the appropriate authorization application service or port.
  ) {}

  async execute(command: UpdateMenuCategoryCommand): Promise<void> {
    // 1. Validate the actor.
    // Ensure actorUserId is present and trusted.

    // 2. Check authorization.
    // Verify that the actor has permission to manage menu categories
    // within the specified organization.

    // 3. Retrieve the menu category.
    // Find the category using organizationId and menuCategoryId.
    // Throw an appropriate application error if the category does not exist.

    // 4. Apply the domain update.
    // Pass only the editable fields from command.input to category.update().
    // Do not allow organizationId or menuCategoryId to be modified.
    // Let the domain entity validate the changes.

    // 5. Persist the changes.
    // Save the updated entity using menuCategoryPort.update().

    // 6. Return.
    // This command has no result payload.

    throw new Error('Not implemented yet');
  }
}
