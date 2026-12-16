import { Inject, Injectable } from '@nestjs/common';
import {
  PUBLIC_BRANCH_MENU_ITEM_LOOKUP,
  type PublicBranchMenuBranchSummary,
  type PublicBranchMenuItemLookup,
  type PublicBranchMenuItemLookupItem,
} from '../../../menu/contracts/public-branch-menu-item-lookup.contract.js';
import type {
  CartMenuBranchSummary,
  CartMenuOffering,
  CartMenuReadPort,
} from '../../application/ports/cart-menu-read.port.js';

@Injectable()
export class MenuContextCartMenuReadAdapter implements CartMenuReadPort {
  constructor(
    @Inject(PUBLIC_BRANCH_MENU_ITEM_LOOKUP)
    private readonly lookup: PublicBranchMenuItemLookup,
  ) {}

  async findOfferingById(
    branchMenuItemId: string,
  ): Promise<CartMenuOffering | null> {
    const item = await this.lookup.findById(branchMenuItemId);

    if (!item) {
      return null;
    }

    return this.toCartMenuOffering(item);
  }

  async findOfferingsByIds(
    branchMenuItemIds: readonly string[],
  ): Promise<ReadonlyMap<string, CartMenuOffering>> {
    if (branchMenuItemIds.length === 0) {
      return new Map();
    }

    const items = await this.lookup.findByIds(branchMenuItemIds);
    const map = new Map<string, CartMenuOffering>();

    for (const item of items) {
      map.set(item.branchMenuItemId, this.toCartMenuOffering(item));
    }

    return map;
  }

  async findBranchSummary(
    branchId: string,
  ): Promise<CartMenuBranchSummary | null> {
    const summary = await this.lookup.findBranchSummary(branchId);

    if (!summary) {
      return null;
    }

    return this.toBranchSummary(summary);
  }

  private toCartMenuOffering(
    item: PublicBranchMenuItemLookupItem,
  ): CartMenuOffering {
    return {
      branchMenuItemId: item.branchMenuItemId,
      menuItemId: item.menuItemId,
      organizationId: item.organizationId,
      branchId: item.branchId,
      isOrganizationActive: item.organizationStatus === 'ACTIVE',
      isBranchActive: item.branchStatus === 'ACTIVE',
      isBranchMenuItemActive: item.branchMenuItemStatus === 'ACTIVE',
      isMenuItemActive: item.menuItemStatus === 'ACTIVE',
      isAvailable: item.availability === 'AVAILABLE',
      nameFa: item.nameFa,
      nameEn: item.nameEn,
      imageId: item.imageId,
      effectivePriceInToman: item.effectivePriceInToman,
    };
  }

  private toBranchSummary(
    summary: PublicBranchMenuBranchSummary,
  ): CartMenuBranchSummary {
    return {
      branchId: summary.branchId,
      organizationId: summary.organizationId,
      nameFa: summary.nameFa,
      nameEn: summary.nameEn,
      isOrganizationActive: summary.organizationStatus === 'ACTIVE',
      isBranchActive: summary.branchStatus === 'ACTIVE',
    };
  }
}
