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
  MENU_CATEGORY_PORT,
  type MenuCategoryPort,
} from '../../ports/menu-category.port.js';
import {
  BRANCH_MENU_CATEGORY_CREATION_AUTHORIZATION_PORT,
  type BranchMenuCategoryCreationAuthorizationPort,
} from '../../ports/branch-menu-category-creation-authorization.port.js';
import { BranchMenuCategory } from '../../../domain/entities/branch-menu-category.js';
import { MenuCategoryNotFoundError } from '../../errors/menu-category-not-found.error.js';
import { BranchMenuCategoryActorRequiredError } from '../../errors/branch-menu-category-actor-required.error.js';
import { BranchMenuCategoryForbiddenError } from '../../errors/branch-menu-category-forbidden.error.js';
import { BranchMenuCategoryAlreadyAssignedError } from '../../errors/branch-menu-category-already-assigned.error.js';
import {
  CreateBranchMenuCategoryCommand,
  type CreateBranchMenuCategoryResult,
} from './create-branch-menu-category.command.js';
import { BranchMenuCategorySourceCategoryArchivedError } from '../../errors/branch-menu-category-source-category-archived.error.js';

@CommandHandler(CreateBranchMenuCategoryCommand)
export class CreateBranchMenuCategoryHandler implements ICommandHandler<
  CreateBranchMenuCategoryCommand,
  CreateBranchMenuCategoryResult
> {
  constructor(
    @Inject(BRANCH_MENU_CATEGORY_PORT)
    private readonly branchMenuCategoryPort: BranchMenuCategoryPort,
    @Inject(MENU_CATEGORY_PORT)
    private readonly menuCategoryPort: MenuCategoryPort,
    @Inject(BRANCH_MENU_CATEGORY_CREATION_AUTHORIZATION_PORT)
    private readonly branchMenuCategoryCreationAuthorizationPort: BranchMenuCategoryCreationAuthorizationPort,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(
    command: CreateBranchMenuCategoryCommand,
  ): Promise<CreateBranchMenuCategoryResult> {
    const actorUserId = command.actorUserId?.trim();

    const { organizationId, branchId, menuCategoryId, displayOrder } =
      command.input;

    // 1. Validate actor.
    if (!actorUserId) {
      throw new BranchMenuCategoryActorRequiredError();
    }

    // 2. Retrieve menu category within the organization.
    const menuCategory = await this.menuCategoryPort.findById(
      organizationId,
      menuCategoryId,
    );

    if (!menuCategory) {
      throw new MenuCategoryNotFoundError(organizationId, menuCategoryId);
    }

    // 3. Validate branch ownership using persisted category information.
    if (
      menuCategory.ownerBranchId !== null &&
      menuCategory.ownerBranchId !== branchId
    ) {
      throw new BranchMenuCategoryForbiddenError(
        'MENU_CATEGORY_BRANCH_SCOPE_MISMATCH',
      );
    }

    // 4. Check authorization for the target branch.
    const isAuthorized =
      await this.branchMenuCategoryCreationAuthorizationPort.canCreateBranchMenuCategory(
        {
          actorUserId,
          organizationId,
          branchId,
        },
      );

    if (!isAuthorized) {
      throw new BranchMenuCategoryForbiddenError();
    }

    // 5. Prevent assigning archived menu categories.
    if (menuCategory.isArchived()) {
      throw new BranchMenuCategorySourceCategoryArchivedError(
        organizationId,
        menuCategoryId,
      );
    }

    // 6. Prevent duplicate branch menu category assignments.
    const existingAssignment =
      await this.branchMenuCategoryPort.findByBranchAndMenuCategory(
        organizationId,
        branchId,
        menuCategoryId,
      );

    if (existingAssignment) {
      throw new BranchMenuCategoryAlreadyAssignedError(
        branchId,
        menuCategoryId,
      );
    }

    // 7. Create the branch menu category entity.
    const branchMenuCategory = BranchMenuCategory.create({
      organizationId,
      branchId,
      menuCategoryId,
      displayOrder,
    });

    // 8. Persist the new branch menu category.
    await this.branchMenuCategoryPort.save(branchMenuCategory);

    // 9. Log successful creation.
    this.logger.info('Branch menu category created', {
      event: 'menu.branch_menu_category.created',
      context: 'menu',
      branchMenuCategoryId: branchMenuCategory.id,
      organizationId: branchMenuCategory.organizationId,
      branchId: branchMenuCategory.branchId,
      menuCategoryId: branchMenuCategory.menuCategoryId,
      actorUserId,
    });

    return {
      branchMenuCategoryId: branchMenuCategory.id,
    };
  }
}
