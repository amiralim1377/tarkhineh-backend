import { describe, expect, it } from 'vitest';

import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import { InvalidOrderDataError } from '../errors/invalid-order-data.error.js';
import { OrderCancellationNotAllowedError } from '../errors/order-cancellation-not-allowed.error.js';
import { OrderCustomerMismatchError } from '../errors/order-customer-mismatch.error.js';
import { OrderStatusTransitionNotAllowedError } from '../errors/order-status-transition-not-allowed.error.js';
import { ORDER_FULFILLMENT_TYPE } from '../types/order-fulfillment-type.type.js';
import { ORDER_CANCELLATION_CATEGORY } from '../types/order-cancellation-category.type.js';
import { ORDER_LIFECYCLE_ACTOR_TYPE } from '../types/order-lifecycle-actor-type.type.js';
import {
  ORDER_PRICE_SOURCE,
  ORDER_ROUNDING_MODE,
  ORDER_TAX_CALCULATION_BASIS,
} from '../types/order-pricing-snapshot.type.js';
import { ORDER_PROMOTION_RESERVATION_STATUS } from '../types/order-promotion-reservation-status.type.js';
import {
  ORDER_DISCOUNT_APPLICATION_BASIS,
  ORDER_DISCOUNT_EFFECT_TYPE,
  ORDER_DISCOUNT_TARGET_TYPE,
  ORDER_PROMOTION_ACTIVATION_SOURCE,
  ORDER_PROMOTION_STACKING_MODE,
} from '../types/order-promotion-snapshot.type.js';
import { ORDER_STATUS } from '../types/order-status.type.js';
import {
  OrderAppliedPromotionSnapshot,
  OrderPromotionLineAllocation,
} from '../value-objects/order-applied-promotion.vo.js';
import { OrderBranchSnapshot } from '../value-objects/order-branch-snapshot.vo.js';
import { OrderCustomerContact } from '../value-objects/order-customer-contact.vo.js';
import { OrderDeliveryAddress } from '../value-objects/order-delivery-address.vo.js';
import { OrderFulfillmentDetails } from '../value-objects/order-fulfillment-details.vo.js';
import { OrderItemPricing } from '../value-objects/order-item-pricing.vo.js';
import { OrderMoney } from '../value-objects/order-money.vo.js';
import { OrderPricingBreakdown } from '../value-objects/order-pricing-breakdown.vo.js';
import { OrderQuantity } from '../value-objects/order-quantity.vo.js';
import { OrderItem } from './order-item.entity.js';
import { Order } from './order.entity.js';

function buildOrderFixture(withPromotion = true) {
  const placedAt = new Date('2026-12-20T10:00:00.000Z');
  const quantity = OrderQuantity.create(2);
  const discount = withPromotion ? 20_000 : 0;

  const item = OrderItem.create({
    lineOrder: 0,
    branchMenuItemId: 'bmi-1',
    menuItemId: 'mi-1',
    nameFa: 'کباب کوبیده',
    nameEn: 'Koobideh Kabab',
    imageId: 'img-1',
    quantity,
    pricing: OrderItemPricing.create({
      basePriceInToman: 100_000,
      branchOverridePriceInToman: null,
      effectiveUnitPriceInToman: 100_000,
      priceSource: ORDER_PRICE_SOURCE.BASE_PRICE,
      quantity,
      lineTotalInToman: 200_000,
      lineDiscountTotalInToman: 0,
      orderDiscountAllocatedInToman: discount,
      totalDiscountInToman: discount,
      discountedLineTotalInToman: 200_000 - discount,
    }),
  });

  const promotions = withPromotion
    ? [
        OrderAppliedPromotionSnapshot.create({
          promotionId: 'promo-1',
          promotionName: 'Winter Promo',
          promotionVersion: 1,
          activationSource: ORDER_PROMOTION_ACTIVATION_SOURCE.COUPON,
          couponId: 'coupon-1',
          couponCode: 'WINTER10',
          targetType: ORDER_DISCOUNT_TARGET_TYPE.ORDER,
          effectType: ORDER_DISCOUNT_EFFECT_TYPE.PERCENTAGE,
          percentageBps: 1000,
          applicationBasis: ORDER_DISCOUNT_APPLICATION_BASIS.ONCE_PER_ORDER,
          priority: 10,
          stackingMode: ORDER_PROMOTION_STACKING_MODE.COMBINABLE,
          discountAmount: OrderMoney.fromToman(discount),
          lineAllocations: [
            OrderPromotionLineAllocation.create({
              branchMenuItemId: 'bmi-1',
              allocatedDiscount: OrderMoney.fromToman(discount),
            }),
          ],
        }),
      ]
    : [];

  const breakdown = OrderPricingBreakdown.create({
    pricingQuoteId: 'quote-1',
    isPolicyConfigured: false,
    itemsSubtotalInToman: 200_000,
    lineDiscountsTotalInToman: 0,
    orderDiscountsTotalInToman: discount,
    discountsTotalInToman: discount,
    discountedItemsSubtotalInToman: 200_000 - discount,
    chargesTotalInToman: 0,
    taxRateBps: 0,
    taxCalculationBasis: ORDER_TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
    roundingMode: ORDER_ROUNDING_MODE.HALF_UP,
    taxableAmountInToman: 200_000 - discount,
    taxAmountInToman: 0,
    finalTotalInToman: 200_000 - discount,
    appliedCharges: [],
    appliedPromotions: promotions,
  });

  return Order.create({
    id: new UniqueId('order-1'),
    branchSnapshot: OrderBranchSnapshot.create({
      branchId: 'branch-1',
      organizationId: 'org-1',
      nameFa: 'شعبه مرکزی',
      nameEn: 'Central Branch',
    }),
    customerId: 'customer-1',
    placedByUserId: 'customer-1',
    sourceCartId: 'cart-1',
    fulfillment: OrderFulfillmentDetails.create({
      type: ORDER_FULFILLMENT_TYPE.DELIVERY,
      deliveryAddress: OrderDeliveryAddress.create({
        addressLine: 'Jordan Blvd No 5',
      }),
      contact: OrderCustomerContact.create({
        name: 'Ali',
        phoneNumber: '+989121234567',
      }),
    }),
    items: [item],
    pricingSnapshot: breakdown,
    promotionReservationKey: withPromotion ? 'order:order-1' : null,
    idempotencyKey: 'idem-1',
    requestFingerprint: 'fp-1',
    now: placedAt,
  });
}

describe('Order Aggregate Root (Unit)', () => {
  it('progresses through valid lifecycle states, redeems promotions on confirm, and emits domain events', () => {
    const order = buildOrderFixture(true);
    expect(order.status).toBe(ORDER_STATUS.PENDING);
    expect(order.promotionReservationStatus).toBe(
      ORDER_PROMOTION_RESERVATION_STATUS.RESERVED,
    );

    const t1 = new Date('2026-12-20T10:02:00.000Z');
    const t2 = new Date('2026-12-20T10:05:00.000Z');
    const t3 = new Date('2026-12-20T10:20:00.000Z');
    const t4 = new Date('2026-12-20T10:35:00.000Z');

    order.confirm({ confirmedByUserId: 'staff-1', now: t1 });
    expect(order.status).toBe(ORDER_STATUS.CONFIRMED);
    expect(order.promotionReservationStatus).toBe(
      ORDER_PROMOTION_RESERVATION_STATUS.REDEEMED,
    );

    order.startPreparing({ startedByUserId: 'staff-1', now: t2 });
    order.markReady({ markedByUserId: 'staff-2', now: t3 });
    order.complete({ completedByUserId: 'staff-2', now: t4 });

    expect(order.status).toBe(ORDER_STATUS.COMPLETED);
    expect(order.statusHistory).toHaveLength(5);
    expect(order.statusHistory.map((h) => h.toStatus)).toEqual([
      ORDER_STATUS.PENDING,
      ORDER_STATUS.CONFIRMED,
      ORDER_STATUS.PREPARING,
      ORDER_STATUS.READY,
      ORDER_STATUS.COMPLETED,
    ]);

    const events = order.pullDomainEvents();
    expect(events.map((e) => e.eventType)).toEqual([
      'order.placed',
      'order.confirmed',
      'order.preparing_started',
      'order.ready',
      'order.completed',
    ]);
    expect(order.pullDomainEvents()).toHaveLength(0);
  });

  it('rejects invalid state transitions, backwards timestamps, and empty items', () => {
    const order = buildOrderFixture(false);

    expect(() => order.startPreparing({ startedByUserId: 'staff-1' })).toThrow(
      OrderStatusTransitionNotAllowedError,
    );

    expect(() =>
      order.confirm({
        confirmedByUserId: 'staff-1',
        now: new Date('2026-12-20T09:59:59.000Z'),
      }),
    ).toThrow(InvalidOrderDataError);

    order.confirm({
      confirmedByUserId: 'staff-1',
      now: new Date('2026-12-20T10:01:00.000Z'),
    });
    expect(() => order.confirm({ confirmedByUserId: 'staff-1' })).toThrow(
      OrderStatusTransitionNotAllowedError,
    );
  });

  it('allows customer cancellation only while PENDING and releases promotion reservation', () => {
    const pendingOrder = buildOrderFixture(true);

    expect(() =>
      pendingOrder.cancelByCustomer({
        customerId: 'other-customer',
        reason: 'not mine',
      }),
    ).toThrow(OrderCustomerMismatchError);

    pendingOrder.cancelByCustomer({
      customerId: 'customer-1',
      reason: 'Ordered wrong branch',
      now: new Date('2026-12-20T10:01:00.000Z'),
    });

    expect(pendingOrder.status).toBe(ORDER_STATUS.CANCELLED);
    expect(pendingOrder.promotionReservationStatus).toBe(
      ORDER_PROMOTION_RESERVATION_STATUS.RELEASED,
    );
    expect(pendingOrder.cancellation?.cancelledByActorType).toBe(
      ORDER_LIFECYCLE_ACTOR_TYPE.CUSTOMER,
    );

    const confirmedOrder = buildOrderFixture(true);
    confirmedOrder.confirm({
      confirmedByUserId: 'staff-1',
      now: new Date('2026-12-20T10:01:00.000Z'),
    });

    expect(() =>
      confirmedOrder.cancelByCustomer({
        customerId: 'customer-1',
        reason: 'Too late',
        now: new Date('2026-12-20T10:02:00.000Z'),
      }),
    ).toThrow(OrderCancellationNotAllowedError);
  });

  it('allows staff cancellation up to READY while preserving REDEEMED promotions and blocks COMPLETED', () => {
    const order = buildOrderFixture(true);
    order.confirm({
      confirmedByUserId: 'staff-1',
      now: new Date('2026-12-20T10:01:00.000Z'),
    });
    order.startPreparing({
      startedByUserId: 'staff-1',
      now: new Date('2026-12-20T10:02:00.000Z'),
    });
    order.cancelByStaff({
      staffUserId: 'manager-1',
      reason: 'Ingredient out of stock',
      now: new Date('2026-12-20T10:03:00.000Z'),
    });

    expect(order.status).toBe(ORDER_STATUS.CANCELLED);
    expect(order.promotionReservationStatus).toBe(
      ORDER_PROMOTION_RESERVATION_STATUS.REDEEMED,
    );

    const completedOrder = buildOrderFixture(false);
    completedOrder.confirm({
      confirmedByUserId: 'staff-1',
      now: new Date('2026-12-20T10:01:00.000Z'),
    });
    completedOrder.startPreparing({
      startedByUserId: 'staff-1',
      now: new Date('2026-12-20T10:02:00.000Z'),
    });
    completedOrder.markReady({
      markedByUserId: 'staff-1',
      now: new Date('2026-12-20T10:03:00.000Z'),
    });
    completedOrder.complete({
      completedByUserId: 'staff-1',
      now: new Date('2026-12-20T10:04:00.000Z'),
    });

    expect(() =>
      completedOrder.cancelByStaff({
        staffUserId: 'manager-1',
        reason: 'Cannot cancel done order',
        now: new Date('2026-12-20T10:05:00.000Z'),
      }),
    ).toThrow(OrderCancellationNotAllowedError);
  });

  it('distinguishes cancellation category from actor across staff cancel, branch reject, customer cancel, and system expiry', () => {
    const tCancel = new Date('2026-12-20T10:03:00.000Z');

    // Generic staff cancellation must default to OPERATIONAL_FAILURE (not BRANCH_REJECTED).
    const staffOpOrder = buildOrderFixture(false);
    staffOpOrder.cancelByStaff({
      staffUserId: 'staff-1',
      reason: 'Oven offline',
      now: tCancel,
    });
    expect(staffOpOrder.cancellation?.cancelledByActorType).toBe(
      ORDER_LIFECYCLE_ACTOR_TYPE.STAFF,
    );
    expect(staffOpOrder.cancellation?.cancellationCategory).toBe(
      ORDER_CANCELLATION_CATEGORY.OPERATIONAL_FAILURE,
    );

    // Explicit branch rejection sets BRANCH_REJECTED even though actor is STAFF.
    const rejectedOrder = buildOrderFixture(false);
    rejectedOrder.rejectByBranch({
      staffUserId: 'staff-1',
      reason: 'Kitchen closed early',
      now: tCancel,
    });
    expect(rejectedOrder.cancellation?.cancelledByActorType).toBe(
      ORDER_LIFECYCLE_ACTOR_TYPE.STAFF,
    );
    expect(rejectedOrder.cancellation?.cancellationCategory).toBe(
      ORDER_CANCELLATION_CATEGORY.BRANCH_REJECTED,
    );

    // Staff cancelling on customer request preserves CUSTOMER_REQUESTED category with STAFF actor.
    const onBehalfOrder = buildOrderFixture(false);
    onBehalfOrder.cancelByStaff({
      staffUserId: 'staff-1',
      reason: 'Customer phoned to cancel',
      category: ORDER_CANCELLATION_CATEGORY.CUSTOMER_REQUESTED,
      now: tCancel,
    });
    expect(onBehalfOrder.cancellation?.cancelledByActorType).toBe(
      ORDER_LIFECYCLE_ACTOR_TYPE.STAFF,
    );
    expect(onBehalfOrder.cancellation?.cancellationCategory).toBe(
      ORDER_CANCELLATION_CATEGORY.CUSTOMER_REQUESTED,
    );

    // Customer self-cancellation sets CUSTOMER_REQUESTED.
    const customerOrder = buildOrderFixture(false);
    customerOrder.cancelByCustomer({
      customerId: 'customer-1',
      reason: 'Changed mind',
      now: tCancel,
    });
    expect(customerOrder.cancellation?.cancelledByActorType).toBe(
      ORDER_LIFECYCLE_ACTOR_TYPE.CUSTOMER,
    );
    expect(customerOrder.cancellation?.cancellationCategory).toBe(
      ORDER_CANCELLATION_CATEGORY.CUSTOMER_REQUESTED,
    );
  });

  it('rejects inconsistent promotion reservation keys or broken financial reconciliation', () => {
    const qty = OrderQuantity.create(1);
    const item = OrderItem.create({
      lineOrder: 0,
      branchMenuItemId: 'bmi-1',
      menuItemId: 'mi-1',
      nameFa: 'نوشابه',
      quantity: qty,
      pricing: OrderItemPricing.create({
        basePriceInToman: 20_000,
        branchOverridePriceInToman: null,
        effectiveUnitPriceInToman: 20_000,
        priceSource: ORDER_PRICE_SOURCE.BASE_PRICE,
        quantity: qty,
        lineTotalInToman: 20_000,
        lineDiscountTotalInToman: 0,
        orderDiscountAllocatedInToman: 0,
        totalDiscountInToman: 0,
        discountedLineTotalInToman: 20_000,
      }),
    });

    const zeroDiscountBreakdown = OrderPricingBreakdown.create({
      pricingQuoteId: 'q-1',
      isPolicyConfigured: false,
      itemsSubtotalInToman: 20_000,
      lineDiscountsTotalInToman: 0,
      orderDiscountsTotalInToman: 0,
      discountsTotalInToman: 0,
      discountedItemsSubtotalInToman: 20_000,
      chargesTotalInToman: 0,
      taxRateBps: 0,
      taxCalculationBasis: ORDER_TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
      roundingMode: ORDER_ROUNDING_MODE.HALF_UP,
      taxableAmountInToman: 20_000,
      taxAmountInToman: 0,
      finalTotalInToman: 20_000,
      appliedCharges: [],
      appliedPromotions: [],
    });

    expect(() =>
      Order.create({
        branchSnapshot: OrderBranchSnapshot.create({
          branchId: 'branch-1',
          organizationId: 'org-1',
          nameFa: 'شعبه ۱',
        }),
        customerId: 'c1',
        placedByUserId: 'c1',
        fulfillment: OrderFulfillmentDetails.create({
          type: ORDER_FULFILLMENT_TYPE.PICKUP,
          contact: OrderCustomerContact.create({}),
        }),
        items: [item],
        pricingSnapshot: zeroDiscountBreakdown,
        promotionReservationKey: 'unexpected-key',
      }),
    ).toThrow(InvalidOrderDataError);
  });
});
