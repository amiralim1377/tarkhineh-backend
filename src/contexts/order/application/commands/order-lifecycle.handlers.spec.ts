import { describe, expect, it, vi } from 'vitest';

import type { Clock } from '../../../../shared/application/ports/clock.port.js';
import type { LoggerPort } from '../../../../shared/application/ports/logger.port.js';
import {
  TRANSACTION_CONTEXT,
  type TransactionContext,
  type TransactionRunner,
} from '../../../../shared/application/ports/transaction-runner.port.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import { OrderItem } from '../../domain/entities/order-item.entity.js';
import { Order } from '../../domain/entities/order.entity.js';
import { OrderCancellationNotAllowedError } from '../../domain/errors/order-cancellation-not-allowed.error.js';
import { ORDER_FULFILLMENT_TYPE } from '../../domain/types/order-fulfillment-type.type.js';
import {
  ORDER_PRICE_SOURCE,
  ORDER_ROUNDING_MODE,
  ORDER_TAX_CALCULATION_BASIS,
} from '../../domain/types/order-pricing-snapshot.type.js';
import { ORDER_PROMOTION_RESERVATION_STATUS } from '../../domain/types/order-promotion-reservation-status.type.js';
import {
  ORDER_DISCOUNT_APPLICATION_BASIS,
  ORDER_DISCOUNT_EFFECT_TYPE,
  ORDER_DISCOUNT_TARGET_TYPE,
  ORDER_PROMOTION_ACTIVATION_SOURCE,
  ORDER_PROMOTION_STACKING_MODE,
} from '../../domain/types/order-promotion-snapshot.type.js';
import { ORDER_STATUS } from '../../domain/types/order-status.type.js';
import {
  OrderAppliedPromotionSnapshot,
  OrderPromotionLineAllocation,
} from '../../domain/value-objects/order-applied-promotion.vo.js';
import { OrderBranchSnapshot } from '../../domain/value-objects/order-branch-snapshot.vo.js';
import { OrderCustomerContact } from '../../domain/value-objects/order-customer-contact.vo.js';
import { OrderFulfillmentDetails } from '../../domain/value-objects/order-fulfillment-details.vo.js';
import { OrderItemPricing } from '../../domain/value-objects/order-item-pricing.vo.js';
import { OrderMoney } from '../../domain/value-objects/order-money.vo.js';
import { OrderPricingBreakdown } from '../../domain/value-objects/order-pricing-breakdown.vo.js';
import { OrderQuantity } from '../../domain/value-objects/order-quantity.vo.js';
import { OrderAuthorizationDeniedError } from '../errors/order-authorization-denied.error.js';
import { OrderBranchNotFoundError } from '../errors/order-branch-not-found.error.js';
import { OrderConcurrencyConflictAppError } from '../errors/order-concurrency-conflict.error.js';
import { OrderNotFoundError } from '../errors/order-not-found.error.js';
import { OrderPromotionReservationExpiredError } from '../errors/order-promotion-reservation-expired.error.js';
import type { OrderAuthorizationPort } from '../ports/order-authorization.port.js';
import type { OrderCustomerPort } from '../ports/order-customer.port.js';
import type { OrderNotificationPort } from '../ports/order-notification.port.js';
import type { OrderOrganizationBranchPort } from '../ports/order-organization-branch.port.js';
import {
  OrderPromotionReservationConflictPortError,
  type OrderPromotionPort,
} from '../ports/order-promotion.port.js';
import {
  OrderConcurrencyConflictError,
  type OrderRepository,
} from '../ports/order.repository.port.js';
import { CancelOrderByCustomerCommand } from './cancel-order-by-customer/cancel-order-by-customer.command.js';
import { CancelOrderByCustomerHandler } from './cancel-order-by-customer/cancel-order-by-customer.handler.js';
import { CancelOrderByStaffCommand } from './cancel-order-by-staff/cancel-order-by-staff.command.js';
import { CancelOrderByStaffHandler } from './cancel-order-by-staff/cancel-order-by-staff.handler.js';
import { CompleteOrderCommand } from './complete-order/complete-order.command.js';
import { CompleteOrderHandler } from './complete-order/complete-order.handler.js';
import { ConfirmOrderCommand } from './confirm-order/confirm-order.command.js';
import { ConfirmOrderHandler } from './confirm-order/confirm-order.handler.js';
import { MarkOrderReadyCommand } from './mark-order-ready/mark-order-ready.command.js';
import { MarkOrderReadyHandler } from './mark-order-ready/mark-order-ready.handler.js';
import { StartPreparingOrderCommand } from './start-preparing-order/start-preparing-order.command.js';
import { StartPreparingOrderHandler } from './start-preparing-order/start-preparing-order.handler.js';

function createOrder(withPromo = true): Order {
  const placedAt = new Date('2026-12-20T12:00:00.000Z');
  const qty = OrderQuantity.create(1);
  const discount = withPromo ? 10_000 : 0;

  return Order.create({
    id: new UniqueId('order-1'),
    branchSnapshot: OrderBranchSnapshot.create({
      branchId: 'branch-1',
      organizationId: 'org-1',
      nameFa: 'شعبه ۱',
    }),
    customerId: 'customer-1',
    placedByUserId: 'customer-1',
    sourceCartId: 'cart-1',
    fulfillment: OrderFulfillmentDetails.create({
      type: ORDER_FULFILLMENT_TYPE.PICKUP,
      contact: OrderCustomerContact.create({ name: 'Ali' }),
    }),
    items: [
      OrderItem.create({
        lineOrder: 0,
        branchMenuItemId: 'bmi-1',
        menuItemId: 'mi-1',
        nameFa: 'برگر',
        quantity: qty,
        pricing: OrderItemPricing.create({
          basePriceInToman: 100_000,
          branchOverridePriceInToman: null,
          effectiveUnitPriceInToman: 100_000,
          priceSource: ORDER_PRICE_SOURCE.BASE_PRICE,
          quantity: qty,
          lineTotalInToman: 100_000,
          lineDiscountTotalInToman: 0,
          orderDiscountAllocatedInToman: discount,
          totalDiscountInToman: discount,
          discountedLineTotalInToman: 100_000 - discount,
        }),
      }),
    ],
    pricingSnapshot: OrderPricingBreakdown.create({
      pricingQuoteId: 'quote-1',
      isPolicyConfigured: false,
      itemsSubtotalInToman: 100_000,
      lineDiscountsTotalInToman: 0,
      orderDiscountsTotalInToman: discount,
      discountsTotalInToman: discount,
      discountedItemsSubtotalInToman: 100_000 - discount,
      chargesTotalInToman: 0,
      taxRateBps: 0,
      taxCalculationBasis: ORDER_TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
      roundingMode: ORDER_ROUNDING_MODE.HALF_UP,
      taxableAmountInToman: 100_000 - discount,
      taxAmountInToman: 0,
      finalTotalInToman: 100_000 - discount,
      appliedCharges: [],
      appliedPromotions: withPromo
        ? [
            OrderAppliedPromotionSnapshot.create({
              promotionId: 'promo-1',
              promotionName: 'Save 10k',
              promotionVersion: 1,
              activationSource: ORDER_PROMOTION_ACTIVATION_SOURCE.COUPON,
              couponId: 'coupon-1',
              couponCode: 'SAVE10',
              targetType: ORDER_DISCOUNT_TARGET_TYPE.ORDER,
              effectType: ORDER_DISCOUNT_EFFECT_TYPE.FIXED_AMOUNT,
              fixedAmountInToman: 10_000,
              applicationBasis: ORDER_DISCOUNT_APPLICATION_BASIS.ONCE_PER_ORDER,
              priority: 5,
              stackingMode: ORDER_PROMOTION_STACKING_MODE.COMBINABLE,
              discountAmount: OrderMoney.fromToman(10_000),
              lineAllocations: [
                OrderPromotionLineAllocation.create({
                  branchMenuItemId: 'bmi-1',
                  allocatedDiscount: OrderMoney.fromToman(10_000),
                }),
              ],
            }),
          ]
        : [],
    }),
    promotionReservationKey: withPromo ? 'order:order-1' : null,
    now: placedAt,
  });
}

function createHarness(initialOrder: Order) {
  let stored = initialOrder;
  const txContext: TransactionContext = { [TRANSACTION_CONTEXT]: true };

  const orderRepository: OrderRepository = {
    findById: vi
      .fn()
      .mockImplementation(async (id) => (id === stored.id ? stored : null)),
    findByIdForUpdate: vi
      .fn()
      .mockImplementation(async (id) => (id === stored.id ? stored : null)),
    findByOrderNumber: vi.fn().mockResolvedValue(null),
    findByIdempotencyKey: vi.fn().mockResolvedValue(null),
    findBySourceCartId: vi.fn().mockResolvedValue(null),
    save: vi.fn(),
    update: vi.fn().mockImplementation(async (order, expectedVersion) => {
      stored = Order.reconstitute({
        id: order.getId(),
        orderNumber: order.orderNumber,
        branchSnapshot: order.branchSnapshot,
        customerId: order.customerId,
        placedByUserId: order.placedByUserId,
        sourceCartId: order.sourceCartId,
        status: order.status,
        fulfillment: order.fulfillment,
        items: order.items,
        pricingSnapshot: order.pricingSnapshot,
        promotionReservationKey: order.promotionReservationKey,
        promotionReservationStatus: order.promotionReservationStatus,
        idempotencyKey: order.idempotencyKey,
        requestFingerprint: order.requestFingerprint,
        cancellation: order.cancellation,
        statusHistory: order.statusHistory,
        placedAt: order.placedAt,
        confirmedAt: order.confirmedAt,
        preparingStartedAt: order.preparingStartedAt,
        readyAt: order.readyAt,
        completedAt: order.completedAt,
        cancelledAt: order.cancelledAt,
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
        version: expectedVersion + 1,
      });
    }),
  };

  const authorizationPort: OrderAuthorizationPort = {
    canReadOrganizationOrders: vi.fn().mockResolvedValue(true),
    canReadBranchOrders: vi.fn().mockResolvedValue(true),
    canManageBranchOrders: vi.fn().mockResolvedValue(true),
  };

  const organizationBranchPort: OrderOrganizationBranchPort = {
    findOrganizationById: vi
      .fn()
      .mockResolvedValue({ id: 'org-1', status: 'ACTIVE' }),
    findBranchById: vi.fn().mockResolvedValue({
      id: 'branch-1',
      organizationId: 'org-1',
      status: 'ACTIVE',
    }),
  };

  const promotionPort: OrderPromotionPort = {
    confirmRedemptions: vi.fn().mockResolvedValue(undefined),
    releaseReservations: vi.fn().mockResolvedValue(undefined),
  };

  const customerPort: OrderCustomerPort = {
    findCustomerById: vi.fn().mockResolvedValue({
      id: 'customer-1',
      status: 'ACTIVE',
      displayName: 'Ali',
      phone: null,
      email: 'ali@example.com',
      emailVerified: true,
    }),
  };

  const notificationPort: OrderNotificationPort = {
    enqueueOrderNotification: vi.fn().mockResolvedValue(undefined),
  };

  const transactionRunner: TransactionRunner = {
    execute: vi.fn().mockImplementation(async (op) => op(txContext)),
  };

  let tick = 0;
  const clock: Clock = {
    now: () => new Date(Date.parse('2026-12-20T12:01:00.000Z') + ++tick * 1000),
  };

  const logger: LoggerPort = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };

  const branchRejectionContract = {
    createRefundRequestForBranchRejection: vi.fn().mockResolvedValue(null),
    onOrderCancelled: vi.fn().mockResolvedValue(null),
  };

  return {
    orderRepository,
    authorizationPort,
    organizationBranchPort,
    promotionPort,
    customerPort,
    notificationPort,
    branchRejectionContract,
    transactionRunner,
    clock,
    logger,
    confirmHandler: new ConfirmOrderHandler(
      orderRepository,
      authorizationPort,
      organizationBranchPort,
      promotionPort,
      customerPort,
      notificationPort,
      transactionRunner,
      clock,
      logger,
    ),
    preparingHandler: new StartPreparingOrderHandler(
      orderRepository,
      authorizationPort,
      organizationBranchPort,
      customerPort,
      notificationPort,
      transactionRunner,
      clock,
      logger,
    ),
    readyHandler: new MarkOrderReadyHandler(
      orderRepository,
      authorizationPort,
      organizationBranchPort,
      customerPort,
      notificationPort,
      transactionRunner,
      clock,
      logger,
    ),
    completeHandler: new CompleteOrderHandler(
      orderRepository,
      authorizationPort,
      organizationBranchPort,
      customerPort,
      notificationPort,
      transactionRunner,
      clock,
      logger,
    ),
    customerCancelHandler: new CancelOrderByCustomerHandler(
      orderRepository,
      promotionPort,
      customerPort,
      notificationPort,
      transactionRunner,
      clock,
      logger,
      branchRejectionContract,
    ),
    staffCancelHandler: new CancelOrderByStaffHandler(
      orderRepository,
      authorizationPort,
      organizationBranchPort,
      promotionPort,
      customerPort,
      notificationPort,
      transactionRunner,
      clock,
      logger,
      branchRejectionContract,
    ),
  };
}

describe('Order Lifecycle & Cancellation Handlers (Unit)', () => {
  it('confirms pending order, redeems promotions, advances through COMPLETED, and bumps version', async () => {
    const h = createHarness(createOrder(true));

    const confirmed = await h.confirmHandler.execute(
      new ConfirmOrderCommand({
        actorUserId: 'staff-1',
        organizationId: 'org-1',
        branchId: 'branch-1',
        orderId: 'order-1',
      }),
    );
    expect(confirmed.status).toBe(ORDER_STATUS.CONFIRMED);
    expect(confirmed.promotionReservationStatus).toBe(
      ORDER_PROMOTION_RESERVATION_STATUS.REDEEMED,
    );
    expect(confirmed.version).toBe(2);
    expect(h.promotionPort.confirmRedemptions).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        reservationKey: 'order:order-1',
        discountAmountsByPromotionId: { 'promo-1': 10_000 },
        discountAmountsByCouponId: { 'coupon-1': 10_000 },
      }),
    );

    const preparing = await h.preparingHandler.execute(
      new StartPreparingOrderCommand({
        actorUserId: 'staff-1',
        organizationId: 'org-1',
        branchId: 'branch-1',
        orderId: 'order-1',
      }),
    );
    expect(preparing.status).toBe(ORDER_STATUS.PREPARING);
    expect(preparing.version).toBe(3);

    const ready = await h.readyHandler.execute(
      new MarkOrderReadyCommand({
        actorUserId: 'staff-1',
        organizationId: 'org-1',
        branchId: 'branch-1',
        orderId: 'order-1',
      }),
    );
    expect(ready.status).toBe(ORDER_STATUS.READY);
    expect(h.notificationPort.enqueueOrderNotification).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: 'ORDER_READY' }),
      expect.anything(),
    );

    const completed = await h.completeHandler.execute(
      new CompleteOrderCommand({
        actorUserId: 'staff-1',
        organizationId: 'org-1',
        branchId: 'branch-1',
        orderId: 'order-1',
      }),
    );
    expect(completed.status).toBe(ORDER_STATUS.COMPLETED);
    expect(completed.version).toBe(5);
  });

  it('rejects ConfirmOrder when promotion reservation expired without mutating DB', async () => {
    const h = createHarness(createOrder(true));
    vi.mocked(h.promotionPort.confirmRedemptions).mockRejectedValueOnce(
      new OrderPromotionReservationConflictPortError(
        'order:order-1',
        'Reservation expired',
      ),
    );

    await expect(
      h.confirmHandler.execute(
        new ConfirmOrderCommand({
          actorUserId: 'staff-1',
          organizationId: 'org-1',
          branchId: 'branch-1',
          orderId: 'order-1',
        }),
      ),
    ).rejects.toThrow(OrderPromotionReservationExpiredError);
    expect(h.orderRepository.update).not.toHaveBeenCalled();
  });

  it('enforces authorization, branch scoping, and optimistic concurrency mapping', async () => {
    const h = createHarness(createOrder(false));

    vi.mocked(h.authorizationPort.canManageBranchOrders).mockResolvedValueOnce(
      false,
    );
    await expect(
      h.confirmHandler.execute(
        new ConfirmOrderCommand({
          actorUserId: 'outsider',
          organizationId: 'org-1',
          branchId: 'branch-1',
          orderId: 'order-1',
        }),
      ),
    ).rejects.toThrow(OrderAuthorizationDeniedError);

    await expect(
      h.confirmHandler.execute(
        new ConfirmOrderCommand({
          actorUserId: 'staff-1',
          organizationId: 'org-2',
          branchId: 'branch-1',
          orderId: 'order-1',
        }),
      ),
    ).rejects.toThrow(OrderBranchNotFoundError);

    vi.mocked(h.organizationBranchPort.findBranchById).mockResolvedValueOnce({
      id: 'branch-other',
      organizationId: 'org-1',
      status: 'ACTIVE',
    });
    await expect(
      h.confirmHandler.execute(
        new ConfirmOrderCommand({
          actorUserId: 'staff-1',
          organizationId: 'org-1',
          branchId: 'branch-other',
          orderId: 'order-1',
        }),
      ),
    ).rejects.toThrow(OrderNotFoundError);

    vi.mocked(h.orderRepository.update).mockRejectedValueOnce(
      new OrderConcurrencyConflictError('order-1', 1),
    );
    await expect(
      h.confirmHandler.execute(
        new ConfirmOrderCommand({
          actorUserId: 'staff-1',
          organizationId: 'org-1',
          branchId: 'branch-1',
          orderId: 'order-1',
        }),
      ),
    ).rejects.toThrow(OrderConcurrencyConflictAppError);
  });

  it('releases reservations on customer PENDING cancel and preserves REDEEMED on staff post-confirm cancel', async () => {
    const h1 = createHarness(createOrder(true));
    const cancelledByCustomer = await h1.customerCancelHandler.execute(
      new CancelOrderByCustomerCommand({
        customerId: 'customer-1',
        orderId: 'order-1',
        reason: 'Ordered by mistake',
      }),
    );
    expect(cancelledByCustomer.status).toBe(ORDER_STATUS.CANCELLED);
    expect(cancelledByCustomer.promotionReservationStatus).toBe(
      ORDER_PROMOTION_RESERVATION_STATUS.RELEASED,
    );
    expect(h1.promotionPort.releaseReservations).toHaveBeenCalledTimes(1);

    const h2 = createHarness(createOrder(true));
    await h2.confirmHandler.execute(
      new ConfirmOrderCommand({
        actorUserId: 'staff-1',
        organizationId: 'org-1',
        branchId: 'branch-1',
        orderId: 'order-1',
      }),
    );

    await expect(
      h2.customerCancelHandler.execute(
        new CancelOrderByCustomerCommand({
          customerId: 'customer-1',
          orderId: 'order-1',
          reason: 'Late cancel',
        }),
      ),
    ).rejects.toThrow(OrderCancellationNotAllowedError);

    const cancelledByStaff = await h2.staffCancelHandler.execute(
      new CancelOrderByStaffCommand({
        actorUserId: 'manager-1',
        organizationId: 'org-1',
        branchId: 'branch-1',
        orderId: 'order-1',
        reason: 'Equipment breakdown',
      }),
    );
    expect(cancelledByStaff.status).toBe(ORDER_STATUS.CANCELLED);
    expect(cancelledByStaff.promotionReservationStatus).toBe(
      ORDER_PROMOTION_RESERVATION_STATUS.REDEEMED,
    );
    expect(h2.promotionPort.releaseReservations).not.toHaveBeenCalled();
  });

  it('routes explicit BRANCH_REJECTED vs default OPERATIONAL_FAILURE vs CUSTOMER_REQUESTED to payment cancellation contract without misclassifying STAFF actor', async () => {
    const hGeneric = createHarness(createOrder(false));
    await hGeneric.staffCancelHandler.execute(
      new CancelOrderByStaffCommand({
        actorUserId: 'staff-1',
        organizationId: 'org-1',
        branchId: 'branch-1',
        orderId: 'order-1',
        reason: 'Kitchen设备 failure',
      }),
    );
    expect(
      hGeneric.branchRejectionContract.onOrderCancelled,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: 'order-1',
        cancelledByActorType: 'STAFF',
        cancellationCategory: 'OPERATIONAL_FAILURE',
      }),
      expect.anything(),
    );

    const hReject = createHarness(createOrder(false));
    await hReject.staffCancelHandler.execute(
      new CancelOrderByStaffCommand({
        actorUserId: 'staff-1',
        organizationId: 'org-1',
        branchId: 'branch-1',
        orderId: 'order-1',
        reason: 'Out of stock',
        category: 'BRANCH_REJECTED',
      }),
    );
    expect(
      hReject.branchRejectionContract.onOrderCancelled,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: 'order-1',
        cancelledByActorType: 'STAFF',
        cancellationCategory: 'BRANCH_REJECTED',
      }),
      expect.anything(),
    );

    const hCustomer = createHarness(createOrder(false));
    await hCustomer.customerCancelHandler.execute(
      new CancelOrderByCustomerCommand({
        customerId: 'customer-1',
        orderId: 'order-1',
        reason: 'Ordered wrong branch',
      }),
    );
    expect(
      hCustomer.branchRejectionContract.onOrderCancelled,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: 'order-1',
        cancelledByActorType: 'CUSTOMER',
        cancellationCategory: 'CUSTOMER_REQUESTED',
      }),
      expect.anything(),
    );
  });
});
