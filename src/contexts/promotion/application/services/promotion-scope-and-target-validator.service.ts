import { Inject, Injectable } from '@nestjs/common';
import { DISCOUNT_TARGET_TYPE } from '../../domain/types/discount-target-type.type.js';
import type { ExecutionScopeType } from '../../domain/types/execution-scope-type.type.js';
import {
  PROMOTION_OWNER_TYPE,
  type PromotionOwnerType,
} from '../../domain/types/owner-type.type.js';
import type { DiscountTarget } from '../../domain/value-objects/discount-target.vo.js';
import type { ExecutionScope } from '../../domain/value-objects/execution-scope.vo.js';
import { PromotionBranchNotFoundError } from '../errors/promotion-branch-not-found.error.js';
import { PromotionOrganizationNotFoundError } from '../errors/promotion-organization-not-found.error.js';
import { PromotionTargetInvalidError } from '../errors/promotion-target-invalid.error.js';
import { PromotionTargetNotFoundError } from '../errors/promotion-target-not-found.error.js';
import {
  PROMOTION_MENU_READ_PORT,
  type PromotionMenuReadPort,
} from '../ports/promotion-menu-read.port.js';
import {
  PROMOTION_ORGANIZATION_READ_PORT,
  type PromotionOrganizationReadPort,
} from '../ports/promotion-organization-read.port.js';

@Injectable()
export class PromotionScopeAndTargetValidatorService {
  constructor(
    @Inject(PROMOTION_ORGANIZATION_READ_PORT)
    private readonly organizationReadPort: PromotionOrganizationReadPort,
    @Inject(PROMOTION_MENU_READ_PORT)
    private readonly menuReadPort: PromotionMenuReadPort,
  ) {}

  async validateOrganizationAndBranches(input: {
    readonly organizationId: string;
    readonly ownerType: PromotionOwnerType;
    readonly ownerBranchId: string | null;
    readonly scopeType: ExecutionScopeType;
    readonly selectedBranchIds: readonly string[];
  }): Promise<void> {
    const organization = await this.organizationReadPort.findOrganizationById(
      input.organizationId,
    );
    if (!organization) {
      throw new PromotionOrganizationNotFoundError(input.organizationId);
    }

    const branchIdsToVerify = new Set<string>(input.selectedBranchIds);
    if (
      input.ownerType === PROMOTION_OWNER_TYPE.BRANCH &&
      input.ownerBranchId
    ) {
      branchIdsToVerify.add(input.ownerBranchId);
    }

    if (branchIdsToVerify.size === 0) {
      return;
    }

    const branchesById =
      await this.organizationReadPort.findBranchesByOrganizationAndIds(
        input.organizationId,
        [...branchIdsToVerify],
      );

    for (const branchId of branchIdsToVerify) {
      const branch = branchesById.get(branchId);
      if (!branch || branch.organizationId !== input.organizationId) {
        throw new PromotionBranchNotFoundError(branchId);
      }
    }
  }

  async validateBranchBelongsToOrganization(
    organizationId: string,
    branchId: string,
  ): Promise<void> {
    const branch = await this.organizationReadPort.findBranchById(branchId);
    if (!branch || branch.organizationId !== organizationId) {
      throw new PromotionBranchNotFoundError(branchId);
    }
  }

  async validateDiscountTargetReferences(input: {
    readonly organizationId: string;
    readonly scope: ExecutionScope;
    readonly target: DiscountTarget;
  }): Promise<void> {
    const { organizationId, scope, target } = input;

    if (target.targetType === DISCOUNT_TARGET_TYPE.ORDER) {
      return;
    }

    if (target.targetType === DISCOUNT_TARGET_TYPE.PRODUCT) {
      const menuItemIds = target.getMenuItemIds();
      const branchMenuItemIds = target.getBranchMenuItemIds();

      const [menuItemsById, branchMenuItemsById] = await Promise.all([
        menuItemIds.length > 0
          ? this.menuReadPort.findMenuItemsByIds(organizationId, menuItemIds)
          : Promise.resolve(new Map()),
        branchMenuItemIds.length > 0
          ? this.menuReadPort.findBranchMenuItemsByIds(
              organizationId,
              branchMenuItemIds,
            )
          : Promise.resolve(new Map()),
      ]);

      for (const menuItemId of menuItemIds) {
        const ref = menuItemsById.get(menuItemId);
        if (!ref) {
          throw new PromotionTargetNotFoundError('MENU_ITEM', menuItemId);
        }
        if (ref.ownerBranchId !== null) {
          if (scope.isAllOrganizationBranches()) {
            throw new PromotionTargetInvalidError(
              `Branch-owned menu item "${menuItemId}" cannot be targeted by an ALL_ORGANIZATION_BRANCHES promotion.`,
            );
          }
          if (!scope.coversBranch(ref.ownerBranchId)) {
            throw new PromotionTargetInvalidError(
              `Branch-owned menu item "${menuItemId}" belongs to branch "${ref.ownerBranchId}" which is outside the promotion scope.`,
            );
          }
        }
      }

      for (const branchMenuItemId of branchMenuItemIds) {
        const ref = branchMenuItemsById.get(branchMenuItemId);
        if (!ref) {
          throw new PromotionTargetNotFoundError(
            'BRANCH_MENU_ITEM',
            branchMenuItemId,
          );
        }
        if (!scope.coversBranch(ref.branchId)) {
          throw new PromotionTargetInvalidError(
            `Branch menu item "${branchMenuItemId}" belongs to branch "${ref.branchId}" which is outside the promotion scope.`,
          );
        }
      }

      return;
    }

    // CATEGORY
    const menuCategoryIds = target.getMenuCategoryIds();
    const branchMenuCategoryIds = target.getBranchMenuCategoryIds();

    const [menuCategoriesById, branchMenuCategoriesById] = await Promise.all([
      menuCategoryIds.length > 0
        ? this.menuReadPort.findMenuCategoriesByIds(
            organizationId,
            menuCategoryIds,
          )
        : Promise.resolve(new Map()),
      branchMenuCategoryIds.length > 0
        ? this.menuReadPort.findBranchMenuCategoriesByIds(
            organizationId,
            branchMenuCategoryIds,
          )
        : Promise.resolve(new Map()),
    ]);

    for (const menuCategoryId of menuCategoryIds) {
      const ref = menuCategoriesById.get(menuCategoryId);
      if (!ref) {
        throw new PromotionTargetNotFoundError('MENU_CATEGORY', menuCategoryId);
      }
      if (ref.ownerBranchId !== null) {
        if (scope.isAllOrganizationBranches()) {
          throw new PromotionTargetInvalidError(
            `Branch-owned menu category "${menuCategoryId}" cannot be targeted by an ALL_ORGANIZATION_BRANCHES promotion.`,
          );
        }
        if (!scope.coversBranch(ref.ownerBranchId)) {
          throw new PromotionTargetInvalidError(
            `Branch-owned menu category "${menuCategoryId}" belongs to branch "${ref.ownerBranchId}" which is outside the promotion scope.`,
          );
        }
      }
    }

    for (const branchMenuCategoryId of branchMenuCategoryIds) {
      const ref = branchMenuCategoriesById.get(branchMenuCategoryId);
      if (!ref) {
        throw new PromotionTargetNotFoundError(
          'BRANCH_MENU_CATEGORY',
          branchMenuCategoryId,
        );
      }
      if (!scope.coversBranch(ref.branchId)) {
        throw new PromotionTargetInvalidError(
          `Branch menu category "${branchMenuCategoryId}" belongs to branch "${ref.branchId}" which is outside the promotion scope.`,
        );
      }
    }
  }
}
