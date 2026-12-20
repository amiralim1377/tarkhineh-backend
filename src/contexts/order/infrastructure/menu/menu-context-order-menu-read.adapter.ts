import { Inject, Injectable } from '@nestjs/common';

import {
  PUBLIC_BRANCH_MENU_ITEM_LOOKUP,
  type PublicBranchMenuItemLookup,
} from '../../../menu/contracts/public-branch-menu-item-lookup.contract.js';
import type {
  OrderMenuItemSnapshot,
  OrderMenuReadPort,
  OrderMenuSnapshotResult,
} from '../../application/ports/order-menu-read.port.js';

@Injectable()
export class MenuContextOrderMenuReadAdapter implements OrderMenuReadPort {
  constructor(
    @Inject(PUBLIC_BRANCH_MENU_ITEM_LOOKUP)
    private readonly menuLookup: PublicBranchMenuItemLookup,
  ) {}

  async loadBranchItemsSnapshot(input: {
    readonly branchId: string;
    readonly branchMenuItemIds: readonly string[];
  }): Promise<OrderMenuSnapshotResult> {
    const normalizedIds = Array.from(
      new Set(
        input.branchMenuItemIds
          .map((id) => id.trim())
          .filter((id) => id.length > 0),
      ),
    );

    const [branchSummary, lookupItems] = await Promise.all([
      this.menuLookup.findBranchSummary(input.branchId),
      normalizedIds.length > 0
        ? this.menuLookup.findByIds(normalizedIds)
        : Promise.resolve([]),
    ]);

    const itemsByBranchMenuItemId = new Map<string, OrderMenuItemSnapshot>();
    for (const item of lookupItems) {
      if (item.branchId !== input.branchId) {
        continue;
      }
      itemsByBranchMenuItemId.set(item.branchMenuItemId, {
        branchMenuItemId: item.branchMenuItemId,
        menuItemId: item.menuItemId,
        organizationId: item.organizationId,
        branchId: item.branchId,
        nameFa: item.nameFa,
        nameEn: item.nameEn,
        imageId: item.imageId,
        isOrderable: item.isOrderable,
        unavailableReason: item.unavailableReason,
      });
    }

    return {
      branch: branchSummary
        ? {
            branchId: branchSummary.branchId,
            organizationId: branchSummary.organizationId,
            nameFa: branchSummary.nameFa,
            nameEn: branchSummary.nameEn,
            branchStatus: branchSummary.branchStatus,
            organizationStatus: branchSummary.organizationStatus,
          }
        : null,
      itemsByBranchMenuItemId,
    };
  }
}
