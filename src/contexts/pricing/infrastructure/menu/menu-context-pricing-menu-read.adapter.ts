import { Inject, Injectable } from '@nestjs/common';
import {
  PUBLIC_BRANCH_MENU_ITEM_LOOKUP,
  type PublicBranchMenuBranchSummary,
  type PublicBranchMenuItemLookup,
  type PublicBranchMenuItemLookupItem,
} from '../../../menu/contracts/public-branch-menu-item-lookup.contract.js';
import type {
  PricingMenuBranchSummary,
  PricingMenuOffering,
  PricingMenuReadPort,
} from '../../application/ports/pricing-menu-read.port.js';

@Injectable()
export class MenuContextPricingMenuReadAdapter implements PricingMenuReadPort {
  constructor(
    @Inject(PUBLIC_BRANCH_MENU_ITEM_LOOKUP)
    private readonly lookup: PublicBranchMenuItemLookup,
  ) {}

  async findOfferingsByIds(
    branchMenuItemIds: readonly string[],
  ): Promise<ReadonlyMap<string, PricingMenuOffering>> {
    if (branchMenuItemIds.length === 0) {
      return new Map();
    }

    const items = await this.lookup.findByIds(branchMenuItemIds);
    const map = new Map<string, PricingMenuOffering>();

    for (const item of items) {
      map.set(item.branchMenuItemId, this.toPricingMenuOffering(item));
    }

    return map;
  }

  async findBranchSummary(
    branchId: string,
  ): Promise<PricingMenuBranchSummary | null> {
    const summary = await this.lookup.findBranchSummary(branchId);

    if (!summary) {
      return null;
    }

    return this.toBranchSummary(summary);
  }

  private toPricingMenuOffering(
    item: PublicBranchMenuItemLookupItem,
  ): PricingMenuOffering {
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
      basePriceInToman: item.basePriceInToman,
      priceOverrideInToman: item.priceOverrideInToman,
    };
  }

  private toBranchSummary(
    summary: PublicBranchMenuBranchSummary,
  ): PricingMenuBranchSummary {
    return {
      branchId: summary.branchId,
      organizationId: summary.organizationId,
      isOrganizationActive: summary.organizationStatus === 'ACTIVE',
      isBranchActive: summary.branchStatus === 'ACTIVE',
    };
  }
}
