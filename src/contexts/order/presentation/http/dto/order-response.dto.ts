import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import type { PaginatedResult } from '../../../../../shared/application/pagination/contracts/pagination.contract.js';
import { PaginationResponseDto } from '../../../../../shared/presentation/http/dto/pagination-response.dto.js';
import type {
  OrderDetailReadModel,
  OrderSummaryReadModel,
} from '../../../application/read-models/order.read-model.js';
import {
  ORDER_FULFILLMENT_TYPE,
  type OrderFulfillmentType,
} from '../../../domain/types/order-fulfillment-type.type.js';
import {
  ORDER_LIFECYCLE_ACTOR_TYPE,
  type OrderLifecycleActorType,
} from '../../../domain/types/order-lifecycle-actor-type.type.js';
import {
  ORDER_CHARGE_TYPE,
  ORDER_CURRENCY,
  ORDER_PRICE_SOURCE,
  ORDER_ROUNDING_MODE,
  ORDER_TAX_CALCULATION_BASIS,
  type OrderChargeType,
  type OrderCurrency,
  type OrderPriceSource,
  type OrderRoundingMode,
  type OrderTaxCalculationBasis,
} from '../../../domain/types/order-pricing-snapshot.type.js';
import {
  ORDER_PROMOTION_RESERVATION_STATUS,
  type OrderPromotionReservationStatus,
} from '../../../domain/types/order-promotion-reservation-status.type.js';
import {
  ORDER_DISCOUNT_APPLICATION_BASIS,
  ORDER_DISCOUNT_EFFECT_TYPE,
  ORDER_DISCOUNT_TARGET_TYPE,
  ORDER_PROMOTION_ACTIVATION_SOURCE,
  ORDER_PROMOTION_STACKING_MODE,
  type OrderDiscountApplicationBasis,
  type OrderDiscountEffectType,
  type OrderDiscountTargetType,
  type OrderPromotionActivationSource,
  type OrderPromotionStackingMode,
} from '../../../domain/types/order-promotion-snapshot.type.js';
import {
  ORDER_CANCELLATION_CATEGORY,
  type OrderCancellationCategory,
} from '../../../domain/types/order-cancellation-category.type.js';
import {
  ORDER_STATUS,
  type OrderStatus,
} from '../../../domain/types/order-status.type.js';

export class OrderBranchResponseDto {
  @ApiProperty()
  readonly branchId!: string;

  @ApiProperty()
  readonly organizationId!: string;

  @ApiProperty()
  readonly nameFa!: string;

  @ApiPropertyOptional({ nullable: true })
  readonly nameEn!: string | null;
}

export class OrderDeliveryAddressResponseDto {
  @ApiProperty()
  readonly addressLine!: string;

  @ApiPropertyOptional({ nullable: true })
  readonly city!: string | null;

  @ApiPropertyOptional({ nullable: true })
  readonly postalCode!: string | null;

  @ApiPropertyOptional({ nullable: true })
  readonly unit!: string | null;

  @ApiPropertyOptional({ nullable: true })
  readonly deliveryNotes!: string | null;
}

export class OrderCustomerContactResponseDto {
  @ApiPropertyOptional({ nullable: true })
  readonly name!: string | null;

  @ApiPropertyOptional({ nullable: true })
  readonly phoneNumber!: string | null;
}

export class OrderFulfillmentResponseDto {
  @ApiProperty({ enum: ORDER_FULFILLMENT_TYPE })
  readonly type!: OrderFulfillmentType;

  @ApiPropertyOptional({
    type: OrderDeliveryAddressResponseDto,
    nullable: true,
  })
  readonly deliveryAddress!: OrderDeliveryAddressResponseDto | null;

  @ApiPropertyOptional({ nullable: true })
  readonly tableNumber!: string | null;

  @ApiPropertyOptional({ nullable: true })
  readonly customerNote!: string | null;

  @ApiProperty({ type: OrderCustomerContactResponseDto })
  readonly contact!: OrderCustomerContactResponseDto;
}

export class OrderItemResponseDto {
  @ApiProperty()
  readonly id!: string;

  @ApiProperty()
  readonly lineOrder!: number;

  @ApiProperty()
  readonly branchMenuItemId!: string;

  @ApiProperty()
  readonly menuItemId!: string;

  @ApiProperty()
  readonly nameFa!: string;

  @ApiPropertyOptional({ nullable: true })
  readonly nameEn!: string | null;

  @ApiPropertyOptional({ nullable: true })
  readonly imageId!: string | null;

  @ApiProperty()
  readonly quantity!: number;

  @ApiProperty()
  readonly basePriceInToman!: number;

  @ApiPropertyOptional({ nullable: true })
  readonly branchOverridePriceInToman!: number | null;

  @ApiProperty()
  readonly effectiveUnitPriceInToman!: number;

  @ApiProperty({ enum: ORDER_PRICE_SOURCE })
  readonly priceSource!: OrderPriceSource;

  @ApiProperty()
  readonly lineTotalInToman!: number;

  @ApiProperty()
  readonly lineDiscountTotalInToman!: number;

  @ApiProperty()
  readonly orderDiscountAllocatedInToman!: number;

  @ApiProperty()
  readonly totalDiscountInToman!: number;

  @ApiProperty()
  readonly discountedLineTotalInToman!: number;
}

export class OrderAppliedChargeResponseDto {
  @ApiProperty()
  readonly code!: string;

  @ApiProperty({ enum: ORDER_CHARGE_TYPE })
  readonly type!: OrderChargeType;

  @ApiProperty()
  readonly label!: string;

  @ApiProperty()
  readonly amountInToman!: number;

  @ApiProperty()
  readonly taxable!: boolean;
}

export class OrderPromotionLineAllocationResponseDto {
  @ApiProperty()
  readonly branchMenuItemId!: string;

  @ApiProperty()
  readonly allocatedDiscountInToman!: number;
}

export class OrderAppliedPromotionResponseDto {
  @ApiProperty()
  readonly promotionId!: string;

  @ApiProperty()
  readonly promotionName!: string;

  @ApiProperty()
  readonly promotionVersion!: number;

  @ApiPropertyOptional({ nullable: true })
  readonly campaignId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  readonly campaignName!: string | null;

  @ApiProperty({ enum: ORDER_PROMOTION_ACTIVATION_SOURCE })
  readonly activationSource!: OrderPromotionActivationSource;

  @ApiPropertyOptional({ nullable: true })
  readonly couponId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  readonly couponCode!: string | null;

  @ApiProperty({ enum: ORDER_DISCOUNT_TARGET_TYPE })
  readonly targetType!: OrderDiscountTargetType;

  @ApiProperty({ enum: ORDER_DISCOUNT_EFFECT_TYPE })
  readonly effectType!: OrderDiscountEffectType;

  @ApiPropertyOptional({ nullable: true })
  readonly percentageBps!: number | null;

  @ApiPropertyOptional({ nullable: true })
  readonly fixedAmountInToman!: number | null;

  @ApiPropertyOptional({
    enum: ORDER_DISCOUNT_APPLICATION_BASIS,
    nullable: true,
  })
  readonly applicationBasis!: OrderDiscountApplicationBasis | null;

  @ApiPropertyOptional({ nullable: true })
  readonly maxDiscountAmountInToman!: number | null;

  @ApiProperty()
  readonly priority!: number;

  @ApiProperty({ enum: ORDER_PROMOTION_STACKING_MODE })
  readonly stackingMode!: OrderPromotionStackingMode;

  @ApiPropertyOptional({ nullable: true })
  readonly exclusivityGroup!: string | null;

  @ApiProperty()
  readonly discountAmountInToman!: number;

  @ApiProperty({ type: [OrderPromotionLineAllocationResponseDto] })
  readonly lineAllocations!: readonly OrderPromotionLineAllocationResponseDto[];
}

export class OrderPricingResponseDto {
  @ApiProperty()
  readonly pricingQuoteId!: string;

  @ApiProperty()
  readonly isPolicyConfigured!: boolean;

  @ApiProperty({ enum: ORDER_CURRENCY })
  readonly currency!: OrderCurrency;

  @ApiProperty()
  readonly itemsSubtotalInToman!: number;

  @ApiProperty()
  readonly lineDiscountsTotalInToman!: number;

  @ApiProperty()
  readonly orderDiscountsTotalInToman!: number;

  @ApiProperty()
  readonly discountsTotalInToman!: number;

  @ApiProperty()
  readonly discountedItemsSubtotalInToman!: number;

  @ApiProperty()
  readonly chargesTotalInToman!: number;

  @ApiProperty()
  readonly taxRateBps!: number;

  @ApiProperty({ enum: ORDER_TAX_CALCULATION_BASIS })
  readonly taxCalculationBasis!: OrderTaxCalculationBasis;

  @ApiProperty({ enum: ORDER_ROUNDING_MODE })
  readonly roundingMode!: OrderRoundingMode;

  @ApiProperty()
  readonly taxableAmountInToman!: number;

  @ApiProperty()
  readonly taxAmountInToman!: number;

  @ApiProperty()
  readonly finalTotalInToman!: number;

  @ApiProperty({ type: [OrderAppliedChargeResponseDto] })
  readonly appliedCharges!: readonly OrderAppliedChargeResponseDto[];

  @ApiProperty({ type: [OrderAppliedPromotionResponseDto] })
  readonly appliedPromotions!: readonly OrderAppliedPromotionResponseDto[];
}

export class OrderCancellationResponseDto {
  @ApiProperty({ enum: ORDER_LIFECYCLE_ACTOR_TYPE })
  readonly cancelledByActorType!: OrderLifecycleActorType;

  @ApiPropertyOptional({ nullable: true })
  readonly cancelledByUserId!: string | null;

  @ApiPropertyOptional({
    enum: ORDER_CANCELLATION_CATEGORY,
    nullable: true,
  })
  readonly cancellationCategory!: OrderCancellationCategory | null;

  @ApiProperty()
  readonly reason!: string;

  @ApiProperty()
  readonly cancelledAt!: Date;
}

export class OrderStatusHistoryEntryResponseDto {
  @ApiPropertyOptional({ enum: ORDER_STATUS, nullable: true })
  readonly fromStatus!: OrderStatus | null;

  @ApiProperty({ enum: ORDER_STATUS })
  readonly toStatus!: OrderStatus;

  @ApiProperty({ enum: ORDER_LIFECYCLE_ACTOR_TYPE })
  readonly changedByActorType!: OrderLifecycleActorType;

  @ApiPropertyOptional({ nullable: true })
  readonly changedByUserId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  readonly reason!: string | null;

  @ApiProperty()
  readonly occurredAt!: Date;
}

export class OrderDetailResponseDto {
  @ApiProperty()
  readonly id!: string;

  @ApiProperty()
  readonly orderNumber!: string;

  @ApiProperty()
  readonly organizationId!: string;

  @ApiProperty()
  readonly branchId!: string;

  @ApiProperty({ type: OrderBranchResponseDto })
  readonly branch!: OrderBranchResponseDto;

  @ApiProperty()
  readonly customerId!: string;

  @ApiProperty()
  readonly placedByUserId!: string;

  @ApiPropertyOptional({ nullable: true })
  readonly sourceCartId!: string | null;

  @ApiProperty({ enum: ORDER_STATUS })
  readonly status!: OrderStatus;

  @ApiProperty({ type: OrderFulfillmentResponseDto })
  readonly fulfillment!: OrderFulfillmentResponseDto;

  @ApiProperty({ type: [OrderItemResponseDto] })
  readonly items!: readonly OrderItemResponseDto[];

  @ApiProperty({ type: OrderPricingResponseDto })
  readonly pricing!: OrderPricingResponseDto;

  @ApiPropertyOptional({ nullable: true })
  readonly promotionReservationKey!: string | null;

  @ApiProperty({ enum: ORDER_PROMOTION_RESERVATION_STATUS })
  readonly promotionReservationStatus!: OrderPromotionReservationStatus;

  @ApiPropertyOptional({ type: OrderCancellationResponseDto, nullable: true })
  readonly cancellation!: OrderCancellationResponseDto | null;

  @ApiProperty({ type: [OrderStatusHistoryEntryResponseDto] })
  readonly statusHistory!: readonly OrderStatusHistoryEntryResponseDto[];

  @ApiProperty()
  readonly placedAt!: Date;

  @ApiPropertyOptional({ nullable: true })
  readonly confirmedAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  readonly preparingStartedAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  readonly readyAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  readonly completedAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  readonly cancelledAt!: Date | null;

  @ApiProperty()
  readonly createdAt!: Date;

  @ApiProperty()
  readonly updatedAt!: Date;

  @ApiProperty()
  readonly version!: number;

  static from(model: OrderDetailReadModel): OrderDetailResponseDto {
    return Object.assign(new OrderDetailResponseDto(), model);
  }
}

export class OrderSummaryResponseDto {
  @ApiProperty()
  readonly id!: string;

  @ApiProperty()
  readonly orderNumber!: string;

  @ApiProperty()
  readonly organizationId!: string;

  @ApiProperty()
  readonly branchId!: string;

  @ApiProperty()
  readonly branchNameFa!: string;

  @ApiPropertyOptional({ nullable: true })
  readonly branchNameEn!: string | null;

  @ApiProperty()
  readonly customerId!: string;

  @ApiProperty({ enum: ORDER_STATUS })
  readonly status!: OrderStatus;

  @ApiProperty({ enum: ORDER_FULFILLMENT_TYPE })
  readonly fulfillmentType!: OrderFulfillmentType;

  @ApiProperty()
  readonly itemsCount!: number;

  @ApiProperty()
  readonly totalQuantity!: number;

  @ApiProperty()
  readonly finalTotalInToman!: number;

  @ApiProperty({ enum: ORDER_CURRENCY })
  readonly currency!: OrderCurrency;

  @ApiProperty()
  readonly placedAt!: Date;

  @ApiProperty()
  readonly updatedAt!: Date;

  @ApiProperty()
  readonly version!: number;

  static from(model: OrderSummaryReadModel): OrderSummaryResponseDto {
    return Object.assign(new OrderSummaryResponseDto(), model);
  }
}

export class PaginatedOrderSummaryResponseDto {
  @ApiProperty({ type: [OrderSummaryResponseDto] })
  readonly items!: readonly OrderSummaryResponseDto[];

  @ApiProperty({ type: PaginationResponseDto })
  readonly pagination!: PaginationResponseDto;

  static from(
    result: PaginatedResult<OrderSummaryReadModel>,
  ): PaginatedOrderSummaryResponseDto {
    return Object.assign(new PaginatedOrderSummaryResponseDto(), {
      items: result.items.map((item) => OrderSummaryResponseDto.from(item)),
      pagination: new PaginationResponseDto(result.pagination),
    });
  }
}
