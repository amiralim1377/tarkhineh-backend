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
import { MenuCategoryActorRequiredError } from '../../errors/menu-category-actor-required.error.js';
import { MenuCategoryForbiddenError } from '../../errors/menu-category-forbidden.error.js';
import { MenuCategoryNotFoundError } from '../../errors/menu-category-not-found.error.js';
import { UpdateMenuCategoryCommand } from './update-menu-category.command.js';

// TODO: Import MenuCategoryUpdateAuthorizationPort and its injection token.

@CommandHandler(UpdateMenuCategoryCommand)
export class UpdateMenuCategoryHandler implements ICommandHandler<
  UpdateMenuCategoryCommand,
  void
> {
  constructor(
    @Inject(MENU_CATEGORY_PORT)
    private readonly menuCategoryPort: MenuCategoryPort,

    // TODO: Inject MenuCategoryUpdateAuthorizationPort.

    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: UpdateMenuCategoryCommand): Promise<void> {
    const actorUserId = command.actorUserId;
    const { organizationId, menuCategoryId } = command.input;

    // ============================================================
    // 1. VALIDATE ACTOR
    // ============================================================

    // Ensure an authenticated actor is present.
    // The actor ID must originate from the authenticated principal,
    // not from an untrusted request body.
    // Throw MenuCategoryActorRequiredError when it is missing or blank.

    // ============================================================
    // 2. RETRIEVE MENU CATEGORY
    // ============================================================

    // Retrieve the category using both organizationId and menuCategoryId.
    // This ensures that the category belongs to the requested organization.
    // Throw MenuCategoryNotFoundError when the category does not exist.

    // Important:
    // Do not trust ownerBranchId from the request.
    // The authoritative ownership information comes from the retrieved entity.

    // ============================================================
    // 3. CHECK AUTHORIZATION
    // ============================================================

    // Check whether the actor can update this menu category.
    //
    // Authorization input must include:
    // - actorUserId
    // - category.organizationId
    // - category.ownerBranchId
    //
    // Authorization rules:
    // - Organization-level permission:
    //   organization.menu.categories.update
    //
    // - Branch-level permission:
    //   branch.menu.categories.update
    //   checked against the exact ownerBranchId.
    //
    // A branch-level permission must never authorize updating
    // an organization-owned category.
    //
    // Follow the same organization-first authorization precedence
    // currently used by MenuCategoryCreationAuthorizationAdapter.
    //
    // Throw MenuCategoryForbiddenError when authorization is denied.

    // ============================================================
    // 4. APPLY DOMAIN UPDATE
    // ============================================================

    // Call category.update() with only editable fields:
    //
    // - nameFa
    // - nameEn
    // - descriptionFa
    // - descriptionEn
    // - imageId
    //
    // Do not pass:
    // - id
    // - organizationId
    // - ownerBranchId
    // - status
    // - createdAt
    // - updatedAt
    //
    // Do not duplicate domain validation in this Handler.
    // The MenuCategory entity owns its update rules.

    // ============================================================
    // 5. PERSIST CHANGES
    // ============================================================

    // Persist the updated entity through menuCategoryPort.update().
    // Do not use save(), because this is an existing category.

    // ============================================================
    // 6. LOG SUCCESS
    // ============================================================

    // Log the successful update using LOGGER_PORT.
    // Follow the existing menu.category.created logging convention.
    //
    // Suggested event:
    // menu.category.updated
    //
    // Include:
    // - menuCategoryId
    // - organizationId
    // - ownerBranchId
    // - actorUserId

    // ============================================================
    // 7. RETURN
    // ============================================================

    // This command has no result payload.
  }
}
