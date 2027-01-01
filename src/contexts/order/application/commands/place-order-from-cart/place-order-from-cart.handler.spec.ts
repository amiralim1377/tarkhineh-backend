import { describe, expect, it, vi } from 'vitest';

import type { Clock } from '../../../../../shared/application/ports/clock.port.js';
import type { LoggerPort } from '../../../../../shared/application/ports/logger.port.js';
import type {
  TransactionContext,
  TransactionRunner,
} from '../../../../../shared/application/ports/transaction-runner.port.js';
import { TRANSACTION_CONTEXT } from '../../../../../shared/application/ports/transaction-runner.port.js';
import { InvalidOrderDataError } from '../../../domain/errors/invalid-order-data.error.js';
import { ORDER_FULFILLMENT_TYPE } from '../../../domain/types/order-fulfillment-type.type.js';
import {
  ORDER_PRICE_SOURCE,
  ORDER_ROUNDING_MODE,
  ORDER_TAX_CALCULATION_BASIS,
} from '../../../domain/types/order-pricing-snapshot.type.js';
import { ORDER_PROMOTION_RESERVATION_STATUS } from '../../../domain/types/order-promotion-reservation-status.type.js';
import {
  ORDER_DISCOUNT_APPLICATION_BASIS,
  ORDER_DISCOUNT_EFFECT_TYPE,
  ORDER_DISCOUNT_TARGET_TYPE,
  ORDER_PROMOTION_ACTIVATION_SOURCE,
  ORDER_PROMOTION_STACKING_MODE,
} from '../../../domain/types/order-promotion-snapshot.type.js';
import { OrderCartAlreadyConvertedError } from '../../errors/order-cart-already-converted.error.js';
import { OrderCartBranchMismatchError } from '../../errors/order-cart-branch-mismatch.error.js';
import { OrderCartEmptyError } from '../../errors/order-cart-empty.error.js';
import { OrderCartOwnerMismatchError } from '../../errors/order-cart-owner-mismatch.error.js';
import { OrderCheckoutPriceChangedError } from '../../errors/order-checkout-price-changed.error.js';
import { OrderConcurrencyConflictAppError } from '../../errors/order-concurrency-conflict.error.js';
import { OrderCustomerNotActiveError } from '../../errors/order-customer-not-active.error.js';
import { OrderIdempotencyConflictError } from '../../errors/order-idempotency-conflict.error.js';
import { OrderMenuItemUnavailableError } from '../../errors/order-menu-item-unavailable.error.js';
import {
  OrderCartConcurrencyConflictPortError,
  OrderCartOwnerMismatchPortError,
  type OrderCartPort,
} from '../../ports/order-cart.port.js';
import type { OrderCustomerPort } from '../../ports/order-customer.port.js';
import type { OrderMenuReadPort } from '../../ports/order-menu-read.port.js';
import type { OrderNotificationPort } from '../../ports/order-notification.port.js';
import type {
  IssuedOrderPricingQuote,
  OrderPricingPort,
} from '../../ports/order-pricing.port.js';
import type { OrderPromotionPort } from '../../ports/order-promotion.port.js';
import {
  DuplicateOrderCartError,
  type OrderRepository,
} from '../../ports/order.repository.port.js';
import { PlaceOrderFromCartCommand } from './place-order-from-cart.command.js';
import { PlaceOrderFromCartHandler } from './place-order-from-cart.handler.js';

function createStubTxContext(): TransactionContext {
  return { [TRANSACTION_CONTEXT]: true };
}

function createQuotedFixture(): IssuedOrderPricingQuote {
  return {
    quoteId: 'quote-1',
    organizationId: 'org-1',
    branchId: 'branch-1',
    isPolicyConfigured: true,
    fulfillmentType: ORDER_FULFILLMENT_TYPE.DELIVERY,
    usageReservationKey: 'order:reserved-key',
    itemsSubtotalInToman: 200_000,
    lineDiscountsTotalInToman: 0,
    orderDiscountsTotalInToman: 20_000,
    discountsTotalInToman: 20_000,
    discountedItemsSubtotalInToman: 180_000,
    chargesTotalInToman: 15_000,
    taxRateBps: 0,
    taxCalculationBasis: ORDER_TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
    roundingMode: ORDER_ROUNDING_MODE.HALF_UP,
    taxableAmountInToman: 180_000,
    taxAmountInToman: 0,
    finalTotalInToman: 195_000,
    currency: 'TOMAN',
    appliedCharges: [
      {
        code: 'DELIVERY',
        type: 'DELIVERY',
        label: 'Delivery Fee',
        amountInToman: 15_000,
        taxable: false,
      },
    ],
    appliedPromotions: [
      {
        promotionId: 'promo-1',
        promotionName: 'Welcome Coupon',
        promotionVersion: 1,
        campaignId: null,
        campaignName: null,
        activationSource: ORDER_PROMOTION_ACTIVATION_SOURCE.COUPON,
        couponId: 'coupon-1',
        couponCode: 'WELCOME10',
        targetType: ORDER_DISCOUNT_TARGET_TYPE.ORDER,
        effectType: ORDER_DISCOUNT_EFFECT_TYPE.PERCENTAGE,
        percentageBps: 1000,
        fixedAmountInToman: null,
        applicationBasis: ORDER_DISCOUNT_APPLICATION_BASIS.ONCE_PER_ORDER,
        maxDiscountAmountInToman: null,
        priority: 10,
        stackingMode: ORDER_PROMOTION_STACKING_MODE.COMBINABLE,
        exclusivityGroup: null,
        discountAmountInToman: 20_000,
        lineAllocations: [
          {
            branchMenuItemId: 'bmi-1',
            allocatedDiscountInToman: 20_000,
          },
        ],
      },
    ],
    lines: [
      {
        branchMenuItemId: 'bmi-1',
        menuItemId: 'mi-1',
        quantity: 2,
        basePriceInToman: 100_000,
        branchOverridePriceInToman: null,
        effectiveUnitPriceInToman: 100_000,
        priceSource: ORDER_PRICE_SOURCE.BASE_PRICE,
        lineTotalInToman: 200_000,
        lineDiscountTotalInToman: 0,
        orderDiscountAllocatedInToman: 20_000,
        totalDiscountInToman: 20_000,
        discountedLineTotalInToman: 180_000,
        isOrderable: true,
        includedInSubtotal: true,
        unavailableReason: null,
      },
    ],
  };
}

function createSut() {
  const savedOrders: unknown[] = [];
  const orderRepository: OrderRepository = {
    findById: vi.fn().mockResolvedValue(null),
    findByIdForUpdate: vi.fn().mockResolvedValue(null),
    findByOrderNumber: vi.fn().mockResolvedValue(null),
    findByIdempotencyKey: vi.fn().mockResolvedValue(null),
    findBySourceCartId: vi.fn().mockResolvedValue(null),
    save: vi.fn().mockImplementation(async (order) => {
      savedOrders.push(order);
    }),
    update: vi.fn().mockResolvedValue(undefined),
  };

  const cartPort: OrderCartPort = {
    findCheckoutCartForCustomer: vi.fn().mockResolvedValue({
      cartId: 'cart-1',
      customerUserId: 'customer-1',
      branchId: 'branch-1',
      status: 'ACTIVE',
      convertedToOrderId: null,
      version: 3,
      items: [{ branchMenuItemId: 'bmi-1', quantity: 2 }],
    }),
    markCartConverted: vi.fn().mockResolvedValue(undefined),
  };

  const menuReadPort: OrderMenuReadPort = {
    loadBranchItemsSnapshot: vi.fn().mockResolvedValue({
      branch: {
        branchId: 'branch-1',
        organizationId: 'org-1',
        nameFa: 'شعبه مرکزی',
        nameEn: 'Central',
        branchStatus: 'ACTIVE',
        organizationStatus: 'ACTIVE',
      },
      itemsByBranchMenuItemId: new Map([
        [
          'bmi-1',
          {
            branchMenuItemId: 'bmi-1',
            menuItemId: 'mi-1',
            organizationId: 'org-1',
            branchId: 'branch-1',
            nameFa: 'پیتزا مخصوص',
            nameEn: 'Special Pizza',
            imageId: 'img-1',
            isOrderable: true,
            unavailableReason: null,
          },
        ],
      ]),
    }),
  };

  const pricingPort: OrderPricingPort = {
    issueOrderQuote: vi.fn().mockResolvedValue(createQuotedFixture()),
  };

  const promotionPort: OrderPromotionPort = {
    confirmRedemptions: vi.fn().mockResolvedValue(undefined),
    releaseReservations: vi.fn().mockResolvedValue(undefined),
  };

  const customerPort: OrderCustomerPort = {
    findCustomerById: vi.fn().mockResolvedValue({
      id: 'customer-1',
      status: 'ACTIVE',
      displayName: 'Sara',
      phone: '+989121234567',
      email: 'sara@example.com',
      emailVerified: true,
    }),
  };

  const notificationPort: OrderNotificationPort = {
    enqueueOrderNotification: vi.fn().mockResolvedValue(undefined),
  };

  const txContext = createStubTxContext();
  const transactionRunner: TransactionRunner = {
    execute: vi.fn().mockImplementation(async (op) => op(txContext)),
  };

  const clock: Clock = {
    now: () => new Date('2026-12-20T12:00:00.000Z'),
  };

  const logger: LoggerPort = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };

  const handler = new PlaceOrderFromCartHandler(
    orderRepository,
    cartPort,
    menuReadPort,
    pricingPort,
    promotionPort,
    customerPort,
    notificationPort,
    transactionRunner,
    clock,
    logger,
    { promotionReservationTtlSeconds: 900 },
  );

  return {
    handler,
    orderRepository,
    cartPort,
    menuReadPort,
    pricingPort,
    promotionPort,
    customerPort,
    notificationPort,
    savedOrders,
    txContext,
  };
}

const VALID_INPUT = {
  customerId: 'customer-1',
  placedByUserId: 'customer-1',
  fulfillmentType: ORDER_FULFILLMENT_TYPE.DELIVERY,
  deliveryAddress: {
    addressLine: 'Tajrish Sq, No 10',
    city: 'Tehran',
  },
  couponCodes: [' welcome10 '],
  idempotencyKey: 'checkout-key-1',
} as const;

describe('PlaceOrderFromCartHandler (Unit)', () => {
  it('places order atomically with Cart conversion, Pricing snapshot, Promotion reservation, and email outbox', async () => {
    const sut = createSut();
    const result = await sut.handler.execute(
      new PlaceOrderFromCartCommand(VALID_INPUT),
    );

    expect(result.status).toBe('PENDING');
    expect(result.sourceCartId).toBe('cart-1');
    expect(result.pricing.pricingQuoteId).toBe('quote-1');
    expect(result.pricing.finalTotalInToman).toBe(195_000);
    expect(result.promotionReservationStatus).toBe(
      ORDER_PROMOTION_RESERVATION_STATUS.RESERVED,
    );
    expect(sut.pricingPort.issueOrderQuote).toHaveBeenCalledWith(
      expect.objectContaining({
        branchId: 'branch-1',
        cartId: 'cart-1',
        couponCodes: ['WELCOME10'],
        usageReservation: expect.objectContaining({
          referenceType: 'ORDER',
          ttlSeconds: 900,
        }),
      }),
    );
    expect(sut.cartPort.markCartConverted).toHaveBeenCalledWith(
      {
        cartId: 'cart-1',
        customerUserId: 'customer-1',
        orderId: result.id,
        expectedVersion: 3,
      },
      sut.txContext,
    );
    expect(sut.notificationPort.enqueueOrderNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'ORDER_PLACED',
        recipientEmail: 'sara@example.com',
      }),
      sut.txContext,
    );
  });

  it('replays idempotently without re-issuing quote and rejects conflicting fingerprint', async () => {
    const sut = createSut();
    await sut.handler.execute(new PlaceOrderFromCartCommand(VALID_INPUT));
    const saved = sut.savedOrders[0] as Awaited<
      ReturnType<OrderRepository['findById']>
    >;

    vi.mocked(sut.orderRepository.findByIdempotencyKey).mockResolvedValue(
      saved,
    );
    vi.mocked(sut.pricingPort.issueOrderQuote).mockClear();

    const replayed = await sut.handler.execute(
      new PlaceOrderFromCartCommand(VALID_INPUT),
    );
    expect(replayed.id).toBe(saved!.id);
    expect(sut.pricingPort.issueOrderQuote).not.toHaveBeenCalled();

    await expect(
      sut.handler.execute(
        new PlaceOrderFromCartCommand({
          ...VALID_INPUT,
          fulfillmentType: ORDER_FULFILLMENT_TYPE.PICKUP,
          deliveryAddress: null,
        }),
      ),
    ).rejects.toThrow(OrderIdempotencyConflictError);
  });

  it('compensates promotion reservation if persistence or Cart conversion fails', async () => {
    const sut = createSut();
    vi.mocked(sut.cartPort.markCartConverted).mockRejectedValueOnce(
      new OrderCartConcurrencyConflictPortError('cart-1'),
    );

    await expect(
      sut.handler.execute(new PlaceOrderFromCartCommand(VALID_INPUT)),
    ).rejects.toThrow(OrderConcurrencyConflictAppError);

    expect(sut.promotionPort.releaseReservations).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        reservationKey: 'order:reserved-key',
        customerId: 'customer-1',
        reason: 'ORDER_CREATION_FAILED',
      }),
    );
  });

  it('recovers winning order when concurrent identical idempotency requests collide on cart unique index', async () => {
    const sut = createSut();
    await sut.handler.execute(new PlaceOrderFromCartCommand(VALID_INPUT));
    const saved = sut.savedOrders[0] as NonNullable<
      Awaited<ReturnType<OrderRepository['findById']>>
    >;

    // Simulate concurrent request: initial findByIdempotencyKey sees null, then save collides on sourceCartId.
    vi.mocked(sut.orderRepository.findByIdempotencyKey)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(saved);
    vi.mocked(sut.orderRepository.save).mockRejectedValueOnce(
      new DuplicateOrderCartError('cart-1'),
    );

    const recovered = await sut.handler.execute(
      new PlaceOrderFromCartCommand(VALID_INPUT),
    );
    expect(recovered.id).toBe(saved.id);
    expect(sut.promotionPort.releaseReservations).toHaveBeenCalledTimes(1);
  });

  it('validates customer status, fulfillment rules, cart ownership/branch/items before pricing', async () => {
    const sut = createSut();

    vi.mocked(sut.customerPort.findCustomerById).mockResolvedValueOnce(null);
    await expect(
      sut.handler.execute(new PlaceOrderFromCartCommand(VALID_INPUT)),
    ).rejects.toThrow(OrderCustomerNotActiveError);

    await expect(
      sut.handler.execute(
        new PlaceOrderFromCartCommand({
          ...VALID_INPUT,
          deliveryAddress: null,
        }),
      ),
    ).rejects.toThrow(InvalidOrderDataError);

    vi.mocked(sut.cartPort.findCheckoutCartForCustomer).mockRejectedValueOnce(
      new OrderCartOwnerMismatchPortError('cart-other', 'customer-1'),
    );
    await expect(
      sut.handler.execute(
        new PlaceOrderFromCartCommand({ ...VALID_INPUT, cartId: 'cart-other' }),
      ),
    ).rejects.toThrow(OrderCartOwnerMismatchError);

    vi.mocked(sut.cartPort.findCheckoutCartForCustomer).mockResolvedValueOnce({
      cartId: 'cart-1',
      customerUserId: 'customer-1',
      branchId: 'branch-1',
      status: 'CONVERTED',
      convertedToOrderId: 'order-prev',
      version: 2,
      items: [],
    });
    await expect(
      sut.handler.execute(new PlaceOrderFromCartCommand(VALID_INPUT)),
    ).rejects.toThrow(OrderCartAlreadyConvertedError);

    vi.mocked(sut.cartPort.findCheckoutCartForCustomer).mockResolvedValueOnce({
      cartId: 'cart-1',
      customerUserId: 'customer-1',
      branchId: null,
      status: 'ACTIVE',
      convertedToOrderId: null,
      version: 1,
      items: [],
    });
    await expect(
      sut.handler.execute(new PlaceOrderFromCartCommand(VALID_INPUT)),
    ).rejects.toThrow(OrderCartEmptyError);

    await expect(
      sut.handler.execute(
        new PlaceOrderFromCartCommand({
          ...VALID_INPUT,
          expectedBranchId: 'different-branch',
        }),
      ),
    ).rejects.toThrow(OrderCartBranchMismatchError);

    vi.mocked(sut.menuReadPort.loadBranchItemsSnapshot).mockResolvedValueOnce({
      branch: {
        branchId: 'branch-1',
        organizationId: 'org-1',
        nameFa: 'شعبه',
        nameEn: null,
        branchStatus: 'ACTIVE',
        organizationStatus: 'ACTIVE',
      },
      itemsByBranchMenuItemId: new Map([
        [
          'bmi-1',
          {
            branchMenuItemId: 'bmi-1',
            menuItemId: 'mi-1',
            organizationId: 'org-1',
            branchId: 'branch-1',
            nameFa: 'پیتزا',
            nameEn: null,
            imageId: null,
            isOrderable: false,
            unavailableReason: 'ITEM_UNAVAILABLE',
          },
        ],
      ]),
    });
    await expect(
      sut.handler.execute(new PlaceOrderFromCartCommand(VALID_INPUT)),
    ).rejects.toThrow(OrderMenuItemUnavailableError);
    expect(sut.pricingPort.issueOrderQuote).not.toHaveBeenCalled();
  });

  it('rejects checkout with OrderCheckoutPriceChangedError and releases promotion reservation when expectedFinalTotalInToman differs from server quote', async () => {
    const sut = createSut();

    await expect(
      sut.handler.execute(
        new PlaceOrderFromCartCommand({
          ...VALID_INPUT,
          expectedFinalTotalInToman: 999_999,
        }),
      ),
    ).rejects.toThrow(OrderCheckoutPriceChangedError);

    expect(sut.savedOrders).toHaveLength(0);
    expect(sut.cartPort.markCartConverted).not.toHaveBeenCalled();
    expect(sut.promotionPort.releaseReservations).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        reservationKey: 'order:reserved-key',
        customerId: 'customer-1',
        reason: 'CHECKOUT_PRICE_CHANGED',
      }),
    );

    const matching = await sut.handler.execute(
      new PlaceOrderFromCartCommand({
        ...VALID_INPUT,
        idempotencyKey: 'checkout-key-matching',
        expectedFinalTotalInToman: 195_000,
      }),
    );
    expect(matching.pricing.finalTotalInToman).toBe(195_000);
  });
});
