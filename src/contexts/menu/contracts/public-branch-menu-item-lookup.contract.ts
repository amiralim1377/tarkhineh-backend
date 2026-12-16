import type {
  BranchStatus,
  OrganizationStatus,
} from '../../organization-management/contracts/lifecycle-status.contract.js';
import type { BranchMenuItemAvailability } from '../domain/types/branch-menu-item-availability.js';
import type { BranchMenuItemStatus } from '../domain/types/branch-menu-item-status.js';
import type { MenuItemStatus } from '../domain/types/menu-item-status.js';

export const PUBLIC_BRANCH_MENU_ITEM_LOOKUP = Symbol(
  'PUBLIC_BRANCH_MENU_ITEM_LOOKUP',
);

export type PublicBranchMenuItemUnavailableReason =
  | 'ORGANIZATION_INACTIVE'
  | 'BRANCH_INACTIVE'
  | 'BRANCH_MENU_ITEM_INACTIVE'
  | 'MENU_ITEM_INACTIVE'
  | 'ITEM_UNAVAILABLE';

export function resolvePublicBranchMenuItemUnavailableReason(input: {
  readonly organizationStatus: OrganizationStatus;
  readonly branchStatus: BranchStatus;
  readonly branchMenuItemStatus: BranchMenuItemStatus;
  readonly menuItemStatus: MenuItemStatus;
  readonly availability: BranchMenuItemAvailability;
}): PublicBranchMenuItemUnavailableReason | null {
  if (input.organizationStatus !== 'ACTIVE') {
    return 'ORGANIZATION_INACTIVE';
  }
  if (input.branchStatus !== 'ACTIVE') {
    return 'BRANCH_INACTIVE';
  }
  if (input.branchMenuItemStatus !== 'ACTIVE') {
    return 'BRANCH_MENU_ITEM_INACTIVE';
  }
  if (input.menuItemStatus !== 'ACTIVE') {
    return 'MENU_ITEM_INACTIVE';
  }
  if (input.availability !== 'AVAILABLE') {
    return 'ITEM_UNAVAILABLE';
  }
  return null;
}

export interface PublicBranchMenuItemLookupItem {
  readonly branchMenuItemId: string;
  readonly menuItemId: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly organizationStatus: OrganizationStatus;
  readonly branchStatus: BranchStatus;
  readonly branchMenuItemStatus: BranchMenuItemStatus;
  readonly availability: BranchMenuItemAvailability;
  readonly menuItemStatus: MenuItemStatus;
  readonly isOrderable: boolean;
  readonly unavailableReason: PublicBranchMenuItemUnavailableReason | null;
  readonly nameFa: string;
  readonly nameEn: string | null;
  readonly imageId: string | null;
  readonly basePriceInToman: number;
  readonly priceOverrideInToman: number | null;
  readonly effectivePriceInToman: number;
}

export interface PublicBranchMenuBranchSummary {
  readonly branchId: string;
  readonly organizationId: string;
  readonly nameFa: string;
  readonly nameEn: string | null;
  readonly branchStatus: BranchStatus;
  readonly organizationStatus: OrganizationStatus;
}

export interface PublicBranchMenuItemLookup {
  findById(
    branchMenuItemId: string,
  ): Promise<PublicBranchMenuItemLookupItem | null>;

  findByIds(
    branchMenuItemIds: readonly string[],
  ): Promise<readonly PublicBranchMenuItemLookupItem[]>;

  findBranchSummary(
    branchId: string,
  ): Promise<PublicBranchMenuBranchSummary | null>;
}
