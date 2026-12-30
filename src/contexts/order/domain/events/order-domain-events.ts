import type { OrderCancellationCategory } from '../types/order-cancellation-category.type.js';
import type { OrderFulfillmentType } from '../types/order-fulfillment-type.type.js';
import type { OrderLifecycleActorType } from '../types/order-lifecycle-actor-type.type.js';
import type { OrderPromotionReservationStatus } from '../types/order-promotion-reservation-status.type.js';
import type { OrderStatus } from '../types/order-status.type.js';

export interface BaseOrderDomainEvent {
  readonly eventType: string;
  readonly occurredAt: Date;
  readonly orderId: string;
  readonly orderNumber: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly customerId: string;
}

export interface OrderPlacedEvent extends BaseOrderDomainEvent {
  readonly eventType: 'order.placed';
  readonly fulfillmentType: OrderFulfillmentType;
  readonly finalTotalInToman: number;
  readonly itemsCount: number;
  readonly sourceCartId: string | null;
  readonly pricingQuoteId: string;
  readonly promotionReservationKey: string | null;
}

export interface OrderConfirmedEvent extends BaseOrderDomainEvent {
  readonly eventType: 'order.confirmed';
  readonly confirmedByUserId: string;
  readonly promotionReservationStatus: OrderPromotionReservationStatus;
}

export interface OrderPreparingStartedEvent extends BaseOrderDomainEvent {
  readonly eventType: 'order.preparing_started';
  readonly startedByUserId: string;
}

export interface OrderReadyEvent extends BaseOrderDomainEvent {
  readonly eventType: 'order.ready';
  readonly markedByUserId: string;
  readonly fulfillmentType: OrderFulfillmentType;
}

export interface OrderCompletedEvent extends BaseOrderDomainEvent {
  readonly eventType: 'order.completed';
  readonly completedByUserId: string;
}

export interface OrderCancelledEvent extends BaseOrderDomainEvent {
  readonly eventType: 'order.cancelled';
  readonly previousStatus: OrderStatus;
  readonly cancelledByActorType: OrderLifecycleActorType;
  readonly cancelledByUserId: string | null;
  readonly cancellationCategory: OrderCancellationCategory | null;
  readonly reason: string;
  readonly promotionReservationStatus: OrderPromotionReservationStatus;
}

export type OrderDomainEvent =
  | OrderPlacedEvent
  | OrderConfirmedEvent
  | OrderPreparingStartedEvent
  | OrderReadyEvent
  | OrderCompletedEvent
  | OrderCancelledEvent;
