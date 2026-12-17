import { Inject, Injectable } from '@nestjs/common';
import {
  PROMOTION_MENU_TARGET_LOOKUP,
  type PromotionMenuTargetLookup,
} from '../../../menu/contracts/promotion-menu-target-lookup.contract.js';
import {
  PUBLIC_BRANCH_MENU_ITEM_LOOKUP,
  type PublicBranchMenuItemLookup,
} from '../../../menu/contracts/public-branch-menu-item-lookup.contract.js';
import type {
  PromotionBranchMenuCategoryRef,
  PromotionBranchMenuItemRef,
  PromotionMenuBranchItemCategories,
  PromotionMenuCategoryRef,
  PromotionMenuItemRef,
  PromotionMenuReadPort,
  PromotionPublicBranchOffering,
} from '../../application/ports/promotion-menu-read.port.js';

@Injectable()
export class MenuContextPromotionReadAdapter implements PromotionMenuReadPort {
  constructor(
    @Inject(PROMOTION_MENU_TARGET_LOOKUP)
    private readonly targetLookup: PromotionMenuTargetLookup,
    @Inject(PUBLIC_BRANCH_MENU_ITEM_LOOKUP)
    private readonly publicOfferingLookup: PublicBranchMenuItemLookup,
  ) {}

  async findBranchMenuItemCategories(
    branchId: string,
    branchMenuItemIds: readonly string[],
  ): Promise<ReadonlyMap<string, PromotionMenuBranchItemCategories>> {
    const records = await this.targetLookup.findBranchMenuItemCategories(
      branchId,
      branchMenuItemIds,
    );
    return new Map(
      records.map((record) => [record.branchMenuItemId, record]),
    );
  }

  async findMenuItemsByIds(
    organizationId: string,
    ids: readonly string[],
  ): Promise<ReadonlyMap<string, PromotionMenuItemRef>> {
    const records = await this.targetLookup.findMenuItemsByIds(
      organizationId,
      ids,
    );
    return new Map(records.map((record) => [record.id, record]));
  }

  async findBranchMenuItemsByIds(
    organizationId: string,
    ids: readonly string[],
  ): Promise<ReadonlyMap<string, PromotionBranchMenuItemRef>> {
    const records = await this.targetLookup.findBranchMenuItemsByIds(
      organizationId,
      ids,
    );
    return new Map(records.map((record) => [record.id, record]));
  }

  async findMenuCategoriesByIds(
    organizationId: string,
    ids: readonly string[],
  ): Promise<ReadonlyMap<string, PromotionMenuCategoryRef>> {
    const records = await this.targetLookup.findMenuCategoriesByIds(
      organizationId,
      ids,
    );
    return new Map(records.map((record) => [record.id, record]));
  }

  async findBranchMenuCategoriesByIds(
    organizationId: string,
    ids: readonly string[],
  ): Promise<ReadonlyMap<string, PromotionBranchMenuCategoryRef>> {
    const records = await this.targetLookup.findBranchMenuCategoriesByIds(
      organizationId,
      ids,
    );
    return new Map(records.map((record) => [record.id, record]));
  }

  async findPublicBranchOfferingsByIds(
    branchMenuItemIds: readonly string[],
  ): Promise<ReadonlyMap<string, PromotionPublicBranchOffering>> {
    const items = await this.publicOfferingLookup.findByIds(branchMenuItemIds);
    const map = new Map<string, PromotionPublicBranchOffering>();

    for (const item of items) {
      map.set(item.branchMenuItemId, {
        branchMenuItemId: item.branchMenuItemId,
        menuItemId: item.menuItemId,
        organizationId: item.organizationId,
        branchId: item.branchId,
        isOrderable: item.isOrderable,
        effectivePriceInToman: item.effectivePriceInToman,
      });
    }

    return map;
  }

  async findBranchSummary(
    branchId: string,
  ): Promise<{ readonly branchId: string; readonly organizationId: string } | null> {
    const summary = await this.publicOfferingLookup.findBranchSummary(branchId);
    if (!summary) {
      return null;
    }

    return {
      branchId: summary.branchId,
      organizationId: summary.organizationId,
    };
  }
}
