import type {
  OrderChargeType,
  OrderCurrency,
  OrderPriceSource,
  OrderRoundingMode,
  OrderTaxCalculationBasis,
} from '../../domain/types/order-pricing-snapshot.type.js';
import type { OrderCancellationCategory } from '../../domain/types/order-cancellation-category.type.js';
import type { OrderFulfillmentType } from '../../domain/types/order-fulfillment-type.type.js';
import type { OrderLifecycleActorType } from '../../domain/types/order-lifecycle-actor-type.type.js';
import type { OrderPromotionReservationStatus } from '../../domain/types/order-promotion-reservation-status.type.js';
import type {
  OrderDiscountApplicationBasis,
  OrderDiscountEffectType,
  OrderDiscountTargetType,
  OrderPromotionActivationSource,
  OrderPromotionStackingMode,
} from '../../domain/types/order-promotion-snapshot.type.js';
import type { OrderPaymentStatus } from '../../domain/types/order-payment-status.type.js';
import type { OrderStatus } from '../../domain/types/order-status.type.js';

export interface OrderBranchReadModel {
  readonly branchId: string;
  readonly organizationId: string;
  readonly nameFa: string;
  readonly nameEn: string | null;
}

export interface OrderDeliveryAddressReadModel {
  readonly addressLine: string;
  readonly city: string | null;
  readonly postalCode: string | null;
  readonly unit: string | null;
  readonly deliveryNotes: string | null;
}

export interface OrderCustomerContactReadModel {
  readonly name: string | null;
  readonly phoneNumber: string | null;
}

export interface OrderFulfillmentReadModel {
  readonly type: OrderFulfillmentType;
  readonly deliveryAddress: OrderDeliveryAddressReadModel | null;
  readonly tableNumber: string | null;
  readonly customerNote: string | null;
  readonly contact: OrderCustomerContactReadModel;
}

export interface OrderItemReadModel {
  readonly id: string;
  readonly lineOrder: number;
  readonly branchMenuItemId: string;
  readonly menuItemId: string;
  readonly nameFa: string;
  readonly nameEn: string | null;
  readonly imageId: string | null;
  readonly quantity: number;
  readonly basePriceInToman: number;
  readonly branchOverridePriceInToman: number | null;
  readonly effectiveUnitPriceInToman: number;
  readonly priceSource: OrderPriceSource;
  readonly lineTotalInToman: number;
  readonly lineDiscountTotalInToman: number;
  readonly orderDiscountAllocatedInToman: number;
  readonly totalDiscountInToman: number;
  readonly discountedLineTotalInToman: number;
}

export interface OrderAppliedChargeReadModel {
  readonly code: string;
  readonly type: OrderChargeType;
  readonly label: string;
  readonly amountInToman: number;
  readonly taxable: boolean;
}

export interface OrderPromotionLineAllocationReadModel {
  readonly branchMenuItemId: string;
  readonly allocatedDiscountInToman: number;
}

export interface OrderAppliedPromotionReadModel {
  readonly promotionId: string;
  readonly promotionName: string;
  readonly promotionVersion: number;
  readonly campaignId: string | null;
  readonly campaignName: string | null;
  readonly activationSource: OrderPromotionActivationSource;
  readonly couponId: string | null;
  readonly couponCode: string | null;
  readonly targetType: OrderDiscountTargetType;
  readonly effectType: OrderDiscountEffectType;
  readonly percentageBps: number | null;
  readonly fixedAmountInToman: number | null;
  readonly applicationBasis: OrderDiscountApplicationBasis | null;
  readonly maxDiscountAmountInToman: number | null;
  readonly priority: number;
  readonly stackingMode: OrderPromotionStackingMode;
  readonly exclusivityGroup: string | null;
  readonly discountAmountInToman: number;
  readonly lineAllocations: readonly OrderPromotionLineAllocationReadModel[];
}

export interface OrderPricingBreakdownReadModel {
  readonly pricingQuoteId: string;
  readonly isPolicyConfigured: boolean;
  readonly currency: OrderCurrency;
  readonly itemsSubtotalInToman: number;
  readonly lineDiscountsTotalInToman: number;
  readonly orderDiscountsTotalInToman: number;
  readonly discountsTotalInToman: number;
  readonly discountedItemsSubtotalInToman: number;
  readonly chargesTotalInToman: number;
  readonly taxRateBps: number;
  readonly taxCalculationBasis: OrderTaxCalculationBasis;
  readonly roundingMode: OrderRoundingMode;
  readonly taxableAmountInToman: number;
  readonly taxAmountInToman: number;
  readonly finalTotalInToman: number;
  readonly appliedCharges: readonly OrderAppliedChargeReadModel[];
  readonly appliedPromotions: readonly OrderAppliedPromotionReadModel[];
}

export interface OrderCancellationReadModel {
  readonly cancelledByActorType: OrderLifecycleActorType;
  readonly cancelledByUserId: string | null;
  readonly cancellationCategory: OrderCancellationCategory | null;
  readonly reason: string;
  readonly cancelledAt: Date;
}

export interface OrderStatusHistoryEntryReadModel {
  readonly fromStatus: OrderStatus | null;
  readonly toStatus: OrderStatus;
  readonly changedByActorType: OrderLifecycleActorType;
  readonly changedByUserId: string | null;
  readonly reason: string | null;
  readonly occurredAt: Date;
}

export interface OrderDetailReadModel {
  readonly id: string;
  readonly orderNumber: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly branch: OrderBranchReadModel;
  readonly customerId: string;
  readonly placedByUserId: string;
  readonly sourceCartId: string | null;
  readonly status: OrderStatus;
  readonly paymentStatus?: OrderPaymentStatus;
  readonly paidAt?: Date | null;
  readonly fulfillment: OrderFulfillmentReadModel;
  readonly items: readonly OrderItemReadModel[];
  readonly pricing: OrderPricingBreakdownReadModel;
  readonly promotionReservationKey: string | null;
  readonly promotionReservationStatus: OrderPromotionReservationStatus;
  readonly cancellation: OrderCancellationReadModel | null;
  readonly statusHistory: readonly OrderStatusHistoryEntryReadModel[];
  readonly placedAt: Date;
  readonly confirmedAt: Date | null;
  readonly preparingStartedAt: Date | null;
  readonly readyAt: Date | null;
  readonly completedAt: Date | null;
  readonly cancelledAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly version: number;
}

export interface OrderSummaryReadModel {
  readonly id: string;
  readonly orderNumber: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchNameFa: string;
  readonly branchNameEn: string | null;
  readonly customerId: string;
  readonly status: OrderStatus;
  readonly paymentStatus?: OrderPaymentStatus;
  readonly paidAt?: Date | null;
  readonly fulfillmentType: OrderFulfillmentType;
  readonly itemsCount: number;
  readonly totalQuantity: number;
  readonly finalTotalInToman: number;
  readonly currency: OrderCurrency;
  readonly placedAt: Date;
  readonly updatedAt: Date;
  readonly version: number;
}
