import type { CartStatus } from '../../domain/enums/cart-status.enum.js';

export type CartItemUnavailableReason =
  | 'OFFERING_NOT_FOUND'
  | 'ORGANIZATION_INACTIVE'
  | 'BRANCH_INACTIVE'
  | 'ITEM_INACTIVE'
  | 'MENU_ITEM_INACTIVE'
  | 'ITEM_UNAVAILABLE';

export interface CartBranchSummaryReadModel {
  readonly id: string;
  readonly organizationId: string;
  readonly nameFa: string;
  readonly nameEn: string | null;
  readonly isActive: boolean;
}

export interface CartItemReadModel {
  readonly id: string;
  readonly branchMenuItemId: string;
  readonly menuItemId: string | null;
  readonly nameFa: string | null;
  readonly nameEn: string | null;
  readonly imageId: string | null;
  readonly quantity: number;
  readonly unitPriceInToman: number | null;
  readonly lineTotalInToman: number | null;
  readonly isOrderable: boolean;
  readonly unavailableReason: CartItemUnavailableReason | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CartReadModel {
  readonly id: string | null;
  readonly ownerType: 'CUSTOMER' | 'GUEST';
  readonly branchId: string | null;
  readonly branch: CartBranchSummaryReadModel | null;
  readonly status: CartStatus;
  readonly items: readonly CartItemReadModel[];
  readonly itemCount: number;
  readonly totalQuantity: number;
  /**
   * Sum of line totals for currently orderable items in Toman.
   */
  readonly subtotalInToman: number;
  readonly hasUnavailableItems: boolean;
  readonly unavailableItemsCount: number;
  readonly createdAt: Date | null;
  readonly updatedAt: Date | null;
  readonly lastActivityAt: Date | null;
}

export interface IssuedGuestCartSession {
  readonly guestId: string;
  readonly rawSessionToken: string;
  readonly rawCsrfToken: string;
  readonly expiresAt: Date;
}
