import type { CartStatus } from '../../domain/enums/cart-status.enum.js';

export type CartItemUnavailableReason =
  | 'OFFERING_NOT_FOUND'
  | 'ORGANIZATION_INACTIVE'
  | 'BRANCH_INACTIVE'
  | 'BRANCH_MENU_ITEM_INACTIVE'
  | 'MENU_ITEM_INACTIVE'
  | 'ITEM_UNAVAILABLE';

export interface CartBranchSummaryReadModel {
  readonly id: string;
  readonly organizationId: string;
  readonly nameFa: string;
  readonly nameEn: string | null;
  readonly isActive: boolean;
}

export interface CartAppliedChargeReadModel {
  readonly code: string;
  readonly type: string;
  readonly label: string;
  readonly amountInToman: number;
  readonly taxable: boolean;
}

export interface CartTaxSummaryReadModel {
  readonly rateBasisPoints: number;
  readonly basis: string;
  readonly roundingMode: string;
  readonly taxableAmountInToman: number;
  readonly taxAmountInToman: number;
}

export interface CartAppliedPromotionReadModel {
  readonly promotionId: string;
  readonly promotionName: string;
  readonly activationSource: 'AUTOMATIC' | 'COUPON';
  readonly couponCode: string | null;
  readonly targetType: 'PRODUCT' | 'CATEGORY' | 'ORDER';
  readonly effectType: 'PERCENTAGE' | 'FIXED_AMOUNT';
  readonly discountAmountInToman: number;
}

export type CartPricingFulfillmentType =
  | 'UNSPECIFIED'
  | 'DELIVERY'
  | 'PICKUP'
  | 'DINE_IN';

export interface CartPricingSummaryReadModel {
  readonly quoteId: string;
  readonly currency: string;
  readonly fulfillmentType: CartPricingFulfillmentType;
  readonly isPolicyConfigured: boolean;
  readonly isPreliminaryEstimate: boolean;
  readonly subtotalInToman: number;
  readonly lineDiscountsTotalInToman: number;
  readonly orderDiscountsTotalInToman: number;
  readonly discountsTotalInToman: number;
  readonly discountedSubtotalInToman: number;
  readonly appliedPromotions: readonly CartAppliedPromotionReadModel[];
  readonly chargesTotalInToman: number;
  readonly taxInToman: number;
  readonly totalInToman: number;
  readonly charges: readonly CartAppliedChargeReadModel[];
  readonly tax: CartTaxSummaryReadModel;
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
  readonly discountTotalInToman: number | null;
  readonly discountedLineTotalInToman: number | null;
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
   * Sum of line totals for currently orderable items in Toman, computed by Pricing.
   */
  readonly subtotalInToman: number;
  readonly pricing: CartPricingSummaryReadModel;
  readonly hasUnavailableItems: boolean;
  readonly unavailableItemsCount: number;
  readonly createdAt: Date | null;
  readonly updatedAt: Date | null;
  readonly lastActivityAt: Date | null;
}
