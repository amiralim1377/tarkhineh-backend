import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  LOGGER_PORT,
  type LoggerPort,
} from '../../../../../shared/application/ports/logger.port.js';
import {
  BRANCH_MENU_ITEM_CATEGORY_PORT,
  type BranchMenuItemCategoryPort,
} from '../../ports/branch-menu-item-category.port.js';
import {
  BRANCH_MENU_ITEM_PORT,
  type BranchMenuItemPort,
} from '../../ports/branch-menu-item.port.js';
import {
  BRANCH_MENU_CATEGORY_PORT,
  type BranchMenuCategoryPort,
} from '../../ports/branch-menu-category.port.js';
import {
  BRANCH_MENU_ITEM_CATEGORY_CREATION_AUTHORIZATION_PORT,
  type BranchMenuItemCategoryCreationAuthorizationPort,
} from '../../ports/branch-menu-item-category-creation-authorization.port.js';
import { BranchMenuItemCategory } from '../../../domain/entities/branch-menu-item-category.js';
import { BranchMenuItemCategoryActorRequiredError } from '../../errors/branch-menu-item-category-actor-required.error.js';
import { BranchMenuItemCategoryForbiddenError } from '../../errors/branch-menu-item-category-forbidden.error.js';
import { BranchMenuItemCategoryAlreadyAssignedError } from '../../errors/branch-menu-item-category-already-assigned.error.js';
import { BranchMenuItemNotFoundError } from '../../errors/branch-menu-item-not-found.error.js';
import { BranchMenuCategoryNotFoundError } from '../../errors/branch-menu-category-not-found.error.js';
import {
  CreateBranchMenuItemCategoryCommand,
  type CreateBranchMenuItemCategoryResult,
} from './create-branch-menu-item-category.command.js';

@CommandHandler(CreateBranchMenuItemCategoryCommand)
export class CreateBranchMenuItemCategoryHandler implements ICommandHandler<
  CreateBranchMenuItemCategoryCommand,
  CreateBranchMenuItemCategoryResult
> {
  constructor(
    @Inject(BRANCH_MENU_ITEM_CATEGORY_PORT)
    private readonly branchMenuItemCategoryPort: BranchMenuItemCategoryPort,
    @Inject(BRANCH_MENU_ITEM_PORT)
    private readonly branchMenuItemPort: BranchMenuItemPort,
    @Inject(BRANCH_MENU_CATEGORY_PORT)
    private readonly branchMenuCategoryPort: BranchMenuCategoryPort,
    @Inject(BRANCH_MENU_ITEM_CATEGORY_CREATION_AUTHORIZATION_PORT)
    private readonly branchMenuItemCategoryCreationAuthorizationPort: BranchMenuItemCategoryCreationAuthorizationPort,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(
    command: CreateBranchMenuItemCategoryCommand,
  ): Promise<CreateBranchMenuItemCategoryResult> {
    const actorUserId = command.actorUserId?.trim();

    const {
      organizationId,
      branchId,
      branchMenuItemId,
      branchMenuCategoryId,
      displayOrder,
    } = command.input;

    // 1. Validate actor.
    if (!actorUserId) {
      throw new BranchMenuItemCategoryActorRequiredError();
    }

    // 2. Check assignment authorization.
    const isAuthorized =
      await this.branchMenuItemCategoryCreationAuthorizationPort.canAssignBranchMenuItemCategory(
        {
          actorUserId,
          organizationId,
          branchId,
        },
      );

    if (!isAuthorized) {
      throw new BranchMenuItemCategoryForbiddenError();
    }

    // 3. Find BranchMenuItem within the target organization and branch.
    const branchMenuItem = await this.branchMenuItemPort.findById(
      organizationId,
      branchId,
      branchMenuItemId,
    );

    if (!branchMenuItem) {
      throw new BranchMenuItemNotFoundError(
        organizationId,
        branchId,
        branchMenuItemId,
      );
    }

    // 4. Find BranchMenuCategory within the target organization and branch.
    const branchMenuCategory = await this.branchMenuCategoryPort.findById(
      organizationId,
      branchId,
      branchMenuCategoryId,
    );

    if (!branchMenuCategory) {
      throw new BranchMenuCategoryNotFoundError(
        organizationId,
        branchId,
        branchMenuCategoryId,
      );
    }

    // 5. Check whether the relationship already exists.
    const existingAssignment =
      await this.branchMenuItemCategoryPort.findByBranchMenuItemAndBranchMenuCategory(
        organizationId,
        branchId,
        branchMenuItemId,
        branchMenuCategoryId,
      );

    if (existingAssignment) {
      throw new BranchMenuItemCategoryAlreadyAssignedError(
        branchId,
        branchMenuItemId,
        branchMenuCategoryId,
      );
    }

    // 6. Create the BranchMenuItemCategory domain entity.
    const assignment = BranchMenuItemCategory.create({
      organizationId,
      branchId,
      branchMenuItemId,
      branchMenuCategoryId,
      displayOrder,
    });

    // 7. Persist the new assignment.
    await this.branchMenuItemCategoryPort.save(assignment);

    // 8. Log successful assignment.
    this.logger.info('Menu item assigned to branch menu category', {
      event: 'menu.branch_menu_item_category.assigned',
      context: 'menu',
      branchMenuItemCategoryId: assignment.id,
      organizationId,
      branchId,
      branchMenuItemId,
      branchMenuCategoryId,
      displayOrder,
      actorUserId,
    });

    // 9. Return result.
    return {
      branchMenuItemCategoryId: assignment.id,
    };
  }
}
