import type { BranchMenuItemStatus } from '../../domain/types/branch-menu-item-status.js';
import type { BranchMenuItemAvailability } from '../../domain/types/branch-menu-item-availability.js';
import type { MenuItemStatus } from '../../domain/types/menu-item-status.js';

export interface BranchMenuItemReadModel {
  readonly id: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly menuItemId: string;

  readonly priceOverrideInToman: number | null;
  readonly effectivePriceInToman: number;

  readonly status: BranchMenuItemStatus;
  readonly availability: BranchMenuItemAvailability;

  readonly menuItem: {
    readonly ownerBranchId: string | null;
    readonly nameFa: string;
    readonly nameEn: string | null;
    readonly descriptionFa: string | null;
    readonly descriptionEn: string | null;
    readonly imageId: string | null;
    readonly basePriceInToman: number;
    readonly status: MenuItemStatus;
  };

  readonly createdAt: Date;
  readonly updatedAt: Date;
}
