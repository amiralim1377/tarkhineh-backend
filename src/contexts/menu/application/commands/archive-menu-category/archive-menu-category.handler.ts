import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';

import {
  MENU_CATEGORY_PORT,
  type MenuCategoryPort,
} from '../../ports/menu-category.port.js';

import { ArchiveMenuCategoryCommand } from './archive-menu-category.command.js';

@CommandHandler(ArchiveMenuCategoryCommand)
export class ArchiveMenuCategoryHandler implements ICommandHandler<
  ArchiveMenuCategoryCommand,
  void
> {
  constructor(
    @Inject(MENU_CATEGORY_PORT)
    private readonly menuCategoryPort: MenuCategoryPort,

    // TODO: Inject the appropriate authorization application service or port.
  ) {}

  async execute(command: ArchiveMenuCategoryCommand): Promise<void> {
    // 1. Validate the actor.
    // Ensure actorUserId is present and trusted.

    // 2. Check authorization.
    // Verify that the actor has permission to archive categories
    // within the specified organization.
    // Consider whether this operation requires a higher permission level.

    // 3. Retrieve the menu category.
    // Find the category using organizationId and menuCategoryId.
    // Throw an appropriate application error if it does not exist.

    // 4. Execute the domain behavior.
    // Call category.archive().
    // The domain entity is responsible for enforcing its own rules.

    // 5. Persist the changes.
    // Save the updated entity using menuCategoryPort.update().

    // 6. Return.
    // This command has no result payload.

    throw new Error('Not implemented yet');
  }
}
