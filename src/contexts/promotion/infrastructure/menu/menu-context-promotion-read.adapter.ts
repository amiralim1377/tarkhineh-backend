import { Inject, Injectable } from '@nestjs/common';
import {
  PROMOTION_MENU_TARGET_LOOKUP,
  type PromotionMenuTargetLookup,
} from '../../../menu/contracts/promotion-menu-target-lookup.contract.js';
import type {
  PromotionBranchMenuCategoryRef,
  PromotionBranchMenuItemRef,
  PromotionMenuBranchItemCategories,
  PromotionMenuCategoryRef,
  PromotionMenuItemRef,
  PromotionMenuReadPort,
} from '../../application/ports/promotion-menu-read.port.js';

@Injectable()
export class MenuContextPromotionReadAdapter implements PromotionMenuReadPort {
  constructor(
    @Inject(PROMOTION_MENU_TARGET_LOOKUP)
    private readonly targetLookup: PromotionMenuTargetLookup,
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
}
