import type { Clock } from '../../../../shared/application/ports/clock.port.js';
import type { LoggerPort } from '../../../../shared/application/ports/logger.port.js';
import type { TransactionContext } from '../../../../shared/application/ports/transaction-runner.port.js';
import type { TransactionRunner } from '../../../../shared/application/ports/transaction-runner.port.js';
import type { Order } from '../../domain/entities/order.entity.js';
import { OrderAuthorizationDeniedError } from '../errors/order-authorization-denied.error.js';
import { OrderBranchNotFoundError } from '../errors/order-branch-not-found.error.js';
import { OrderConcurrencyConflictAppError } from '../errors/order-concurrency-conflict.error.js';
import { OrderNotFoundError } from '../errors/order-not-found.error.js';
import { OrderReadModelMapper } from '../mappers/order-read-model.mapper.js';
import type { OrderAuthorizationPort } from '../ports/order-authorization.port.js';
import type { OrderCustomerPort } from '../ports/order-customer.port.js';
import type {
  OrderNotificationEventType,
  OrderNotificationPort,
} from '../ports/order-notification.port.js';
import type { OrderOrganizationBranchPort } from '../ports/order-organization-branch.port.js';
import {
  OrderConcurrencyConflictError,
  type OrderRepository,
} from '../ports/order.repository.port.js';
import type { OrderDetailReadModel } from '../read-models/order.read-model.js';

export async function loadScopedBranchOrderForStaff(params: {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly orderId: string;
  readonly authorizationPort: OrderAuthorizationPort;
  readonly organizationBranchPort: OrderOrganizationBranchPort;
  readonly orderRepository: OrderRepository;
}): Promise<Order> {
  const allowed = await params.authorizationPort.canManageBranchOrders({
    actorUserId: params.actorUserId,
    organizationId: params.organizationId,
    branchId: params.branchId,
  });
  if (!allowed) {
    throw new OrderAuthorizationDeniedError(
      'Actor is not authorized to manage orders for this branch.',
    );
  }

  const branch = await params.organizationBranchPort.findBranchById(
    params.branchId,
  );
  if (!branch || branch.organizationId !== params.organizationId) {
    throw new OrderBranchNotFoundError(params.branchId);
  }

  const order = await params.orderRepository.findById(params.orderId);
  if (
    !order ||
    order.organizationId !== params.organizationId ||
    order.branchId !== params.branchId
  ) {
    throw new OrderNotFoundError(params.orderId);
  }

  return order;
}

export async function persistOrderTransition(params: {
  readonly orderId: string;
  readonly organizationId?: string;
  readonly branchId?: string;
  readonly orderRepository: OrderRepository;
  readonly customerPort: OrderCustomerPort;
  readonly notificationPort: OrderNotificationPort;
  readonly transactionRunner: TransactionRunner;
  readonly clock: Clock;
  readonly logger: LoggerPort;
  readonly mutate: (order: Order, now: Date) => void;
  readonly notificationEvent?: OrderNotificationEventType;
  readonly cancellationReason?: string | null;
  readonly afterUpdateInTransaction?: (
    order: Order,
    tx: TransactionContext,
    now: Date,
  ) => Promise<void>;
}): Promise<OrderDetailReadModel> {
  let committedEvents: ReturnType<Order['pullDomainEvents']> = [];
  let updatedOrder: Order;

  try {
    updatedOrder = await params.transactionRunner.execute(
      async (tx) => {
        // Acquire Rank 1 (orders FOR UPDATE) before any Payment/Refund lock and
        // reload freshly on every retry attempt for memory-safe rollback.
        const latestOrder = await params.orderRepository.findByIdForUpdate(
          params.orderId,
          tx,
        );
        if (
          !latestOrder ||
          (params.organizationId &&
            latestOrder.organizationId !== params.organizationId) ||
          (params.branchId && latestOrder.branchId !== params.branchId)
        ) {
          throw new OrderNotFoundError(params.orderId);
        }

        // Sample transition timestamp strictly AFTER acquiring the row lock so
        // waiting behind a concurrent Order/Payment writer cannot predate updatedAt.
        const sampledNow = params.clock.now();
        const now =
          sampledNow.getTime() < latestOrder.updatedAt.getTime()
            ? new Date(latestOrder.updatedAt.getTime())
            : sampledNow;

        const expectedVersion = latestOrder.version;
        params.mutate(latestOrder, now);
        const events = latestOrder.pullDomainEvents();

        await params.orderRepository.update(latestOrder, expectedVersion, tx);

        if (params.afterUpdateInTransaction) {
          await params.afterUpdateInTransaction(latestOrder, tx, now);
        }

        if (params.notificationEvent) {
          const customer = await params.customerPort.findCustomerById(
            latestOrder.customerId,
          );
          if (customer?.email && customer.emailVerified) {
            await params.notificationPort.enqueueOrderNotification(
              {
                eventType: params.notificationEvent,
                orderId: latestOrder.id,
                orderNumber: latestOrder.orderNumber.value,
                organizationId: latestOrder.organizationId,
                branchId: latestOrder.branchId,
                branchNameFa: latestOrder.branchSnapshot.nameFa,
                customerId: latestOrder.customerId,
                recipientEmail: customer.email,
                customerName: latestOrder.fulfillment.contact.name,
                fulfillmentType: latestOrder.fulfillment.type,
                finalTotalInToman:
                  latestOrder.pricingSnapshot.finalTotal.amountInToman,
                reason: params.cancellationReason ?? null,
                occurredAt: now,
              },
              tx,
            );
          }
        }

        const reloaded = await params.orderRepository.findById(
          latestOrder.id,
          tx,
        );
        if (!reloaded) {
          throw new OrderNotFoundError(latestOrder.id);
        }

        committedEvents = events;
        return reloaded;
      },
      {
        retry: {
          maxAttempts: 3,
          initialDelayMs: 20,
          maxDelayMs: 200,
        },
      },
    );
  } catch (error) {
    if (error instanceof OrderConcurrencyConflictError) {
      throw new OrderConcurrencyConflictAppError(params.orderId);
    }
    throw error;
  }

  for (const event of committedEvents) {
    params.logger.info('Order lifecycle transition persisted', {
      eventType: event.eventType,
      orderId: event.orderId,
      orderNumber: event.orderNumber,
      organizationId: event.organizationId,
      branchId: event.branchId,
    });
  }

  return OrderReadModelMapper.toDetailReadModel(updatedOrder);
}

export function buildPromotionDiscountMaps(order: Order): {
  readonly discountAmountsByPromotionId: Readonly<Record<string, number>>;
  readonly discountAmountsByCouponId: Readonly<Record<string, number>>;
} {
  const discountAmountsByPromotionId: Record<string, number> = {};
  const discountAmountsByCouponId: Record<string, number> = {};

  for (const promo of order.pricingSnapshot.appliedPromotions) {
    discountAmountsByPromotionId[promo.promotionId] =
      (discountAmountsByPromotionId[promo.promotionId] ?? 0) +
      promo.discountAmount.amountInToman;

    if (promo.couponId !== null) {
      discountAmountsByCouponId[promo.couponId] =
        (discountAmountsByCouponId[promo.couponId] ?? 0) +
        promo.discountAmount.amountInToman;
    }
  }

  return {
    discountAmountsByPromotionId,
    discountAmountsByCouponId,
  };
}
