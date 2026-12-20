export const ORDER_MENU_READ_PORT = Symbol('ORDER_MENU_READ_PORT');

export type OrderMenuBranchStatus = 'ACTIVE' | 'INACTIVE';
export type OrderMenuOrganizationStatus = 'ACTIVE' | 'SUSPENDED';

export interface OrderMenuBranchSummary {
  readonly branchId: string;
  readonly organizationId: string;
  readonly nameFa: string;
  readonly nameEn: string | null;
  readonly branchStatus: OrderMenuBranchStatus;
  readonly organizationStatus: OrderMenuOrganizationStatus;
}

export interface OrderMenuItemSnapshot {
  readonly branchMenuItemId: string;
  readonly menuItemId: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly nameFa: string;
  readonly nameEn: string | null;
  readonly imageId: string | null;
  readonly isOrderable: boolean;
  readonly unavailableReason: string | null;
}

export interface OrderMenuSnapshotResult {
  readonly branch: OrderMenuBranchSummary | null;
  readonly itemsByBranchMenuItemId: ReadonlyMap<string, OrderMenuItemSnapshot>;
}

export interface OrderMenuReadPort {
  loadBranchItemsSnapshot(input: {
    readonly branchId: string;
    readonly branchMenuItemIds: readonly string[];
  }): Promise<OrderMenuSnapshotResult>;
}
