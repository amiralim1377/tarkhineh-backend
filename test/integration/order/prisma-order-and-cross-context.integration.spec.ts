import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  CartCheckoutConcurrencyConflictError,
  CartCheckoutOwnerMismatchError,
} from '../../../src/contexts/cart/contracts/cart-checkout.contract.js';
import { Cart } from '../../../src/contexts/cart/domain/entities/cart.js';
import { CartOwnerType } from '../../../src/contexts/cart/domain/enums/cart-owner-type.enum.js';
import { PrismaCartCheckoutService } from '../../../src/contexts/cart/infrastructure/checkout/prisma-cart-checkout.service.js';
import { PrismaCartRepository } from '../../../src/contexts/cart/infrastructure/persistence/prisma-cart.repository.js';
import { PrismaIdentityAccessUserLookup } from '../../../src/contexts/identity-access/infrastructure/persistence/prisma-identity-access-user-lookup.repository.js';
import {
  DuplicateOrderCartError,
  DuplicateOrderIdempotencyError,
  DuplicateOrderQuoteError,
  OrderConcurrencyConflictError,
} from '../../../src/contexts/order/application/ports/order.repository.port.js';
import { OrderItem } from '../../../src/contexts/order/domain/entities/order-item.entity.js';
import { Order } from '../../../src/contexts/order/domain/entities/order.entity.js';
import { ORDER_FULFILLMENT_TYPE } from '../../../src/contexts/order/domain/types/order-fulfillment-type.type.js';
import {
  ORDER_CHARGE_TYPE,
  ORDER_PRICE_SOURCE,
  ORDER_ROUNDING_MODE,
  ORDER_TAX_CALCULATION_BASIS,
} from '../../../src/contexts/order/domain/types/order-pricing-snapshot.type.js';
import { ORDER_PROMOTION_RESERVATION_STATUS } from '../../../src/contexts/order/domain/types/order-promotion-reservation-status.type.js';
import {
  ORDER_DISCOUNT_APPLICATION_BASIS,
  ORDER_DISCOUNT_EFFECT_TYPE,
  ORDER_DISCOUNT_TARGET_TYPE,
  ORDER_PROMOTION_ACTIVATION_SOURCE,
  ORDER_PROMOTION_STACKING_MODE,
} from '../../../src/contexts/order/domain/types/order-promotion-snapshot.type.js';
import { ORDER_STATUS } from '../../../src/contexts/order/domain/types/order-status.type.js';
import { OrderAppliedCharge } from '../../../src/contexts/order/domain/value-objects/order-applied-charge.vo.js';
import {
  OrderAppliedPromotionSnapshot,
  OrderPromotionLineAllocation,
} from '../../../src/contexts/order/domain/value-objects/order-applied-promotion.vo.js';
import { OrderBranchSnapshot } from '../../../src/contexts/order/domain/value-objects/order-branch-snapshot.vo.js';
import { OrderCustomerContact } from '../../../src/contexts/order/domain/value-objects/order-customer-contact.vo.js';
import { OrderDeliveryAddress } from '../../../src/contexts/order/domain/value-objects/order-delivery-address.vo.js';
import { OrderFulfillmentDetails } from '../../../src/contexts/order/domain/value-objects/order-fulfillment-details.vo.js';
import { OrderItemPricing } from '../../../src/contexts/order/domain/value-objects/order-item-pricing.vo.js';
import { OrderMoney } from '../../../src/contexts/order/domain/value-objects/order-money.vo.js';
import { OrderPricingBreakdown } from '../../../src/contexts/order/domain/value-objects/order-pricing-breakdown.vo.js';
import { OrderQuantity } from '../../../src/contexts/order/domain/value-objects/order-quantity.vo.js';
import { PrismaOrderReadRepository } from '../../../src/contexts/order/infrastructure/persistence/prisma-order-read.repository.js';
import { PrismaOrderRepository } from '../../../src/contexts/order/infrastructure/persistence/prisma-order.repository.js';
import type { PrismaClient } from '../../../src/generated/prisma/client.js';
import type { PrismaService } from '../../../src/prisma/prisma.service.js';
import { PrismaTransactionRunner } from '../../../src/prisma/transaction/prisma-transaction-runner.js';
import { UniqueId } from '../../../src/shared/domain/value-objects/unique-id.vo.js';
import { registerIntegrationTestInfrastructure } from '../infrastructure/testing/integration-test-infrastructure.js';

const infrastructure = registerIntegrationTestInfrastructure();

function buildRichOrder(overrides?: {
  readonly id?: string;
  readonly organizationId?: string;
  readonly branchId?: string;
  readonly customerId?: string;
  readonly sourceCartId?: string | null;
  readonly pricingQuoteId?: string;
  readonly idempotencyKey?: string | null;
  readonly requestFingerprint?: string | null;
  readonly fulfillmentType?: 'DELIVERY' | 'PICKUP';
  readonly placedAt?: Date;
}): Order {
  const orderId = overrides?.id ?? randomUUID();
  const orgId = overrides?.organizationId ?? randomUUID();
  const branchId = overrides?.branchId ?? randomUUID();
  const customerId = overrides?.customerId ?? randomUUID();
  const placedAt = overrides?.placedAt ?? new Date('2026-12-20T10:00:00.000Z');
  const fulfillmentType =
    overrides?.fulfillmentType ?? ORDER_FULFILLMENT_TYPE.DELIVERY;

  const qty1 = OrderQuantity.create(2);
  const qty2 = OrderQuantity.create(1);

  const item1 = OrderItem.create({
    lineOrder: 0,
    branchMenuItemId: 'bmi-1',
    menuItemId: 'mi-1',
    nameFa: 'کباب کوبیده',
    nameEn: 'Koobideh',
    imageId: 'img-1',
    quantity: qty1,
    pricing: OrderItemPricing.create({
      basePriceInToman: 250_000,
      branchOverridePriceInToman: 240_000,
      effectiveUnitPriceInToman: 240_000,
      priceSource: ORDER_PRICE_SOURCE.BRANCH_OVERRIDE,
      quantity: qty1,
      lineTotalInToman: 480_000,
      lineDiscountTotalInToman: 48_000,
      orderDiscountAllocatedInToman: 12_000,
      totalDiscountInToman: 60_000,
      discountedLineTotalInToman: 420_000,
    }),
  });

  const item2 = OrderItem.create({
    lineOrder: 1,
    branchMenuItemId: 'bmi-2',
    menuItemId: 'mi-2',
    nameFa: 'دوغ',
    quantity: qty2,
    pricing: OrderItemPricing.create({
      basePriceInToman: 40_000,
      branchOverridePriceInToman: null,
      effectiveUnitPriceInToman: 40_000,
      priceSource: ORDER_PRICE_SOURCE.BASE_PRICE,
      quantity: qty2,
      lineTotalInToman: 40_000,
      lineDiscountTotalInToman: 0,
      orderDiscountAllocatedInToman: 0,
      totalDiscountInToman: 0,
      discountedLineTotalInToman: 40_000,
    }),
  });

  const promo1 = OrderAppliedPromotionSnapshot.create({
    promotionId: 'promo-line',
    promotionName: '10% Kabab',
    promotionVersion: 2,
    campaignId: 'camp-1',
    campaignName: 'Winter Campaign',
    activationSource: ORDER_PROMOTION_ACTIVATION_SOURCE.AUTOMATIC,
    targetType: ORDER_DISCOUNT_TARGET_TYPE.PRODUCT,
    effectType: ORDER_DISCOUNT_EFFECT_TYPE.PERCENTAGE,
    percentageBps: 1000,
    applicationBasis: null,
    maxDiscountAmountInToman: 100_000,
    priority: 20,
    stackingMode: ORDER_PROMOTION_STACKING_MODE.COMBINABLE,
    exclusivityGroup: null,
    discountAmount: OrderMoney.fromToman(48_000),
    lineAllocations: [
      OrderPromotionLineAllocation.create({
        branchMenuItemId: 'bmi-1',
        allocatedDiscount: OrderMoney.fromToman(48_000),
      }),
    ],
  });

  const promo2 = OrderAppliedPromotionSnapshot.create({
    promotionId: 'promo-coupon',
    promotionName: 'Coupon 12k',
    promotionVersion: 1,
    activationSource: ORDER_PROMOTION_ACTIVATION_SOURCE.COUPON,
    couponId: 'coupon-1',
    couponCode: 'SAVE12K',
    targetType: ORDER_DISCOUNT_TARGET_TYPE.ORDER,
    effectType: ORDER_DISCOUNT_EFFECT_TYPE.FIXED_AMOUNT,
    fixedAmountInToman: 12_000,
    applicationBasis: ORDER_DISCOUNT_APPLICATION_BASIS.ONCE_PER_ORDER,
    priority: 10,
    stackingMode: ORDER_PROMOTION_STACKING_MODE.COMBINABLE,
    discountAmount: OrderMoney.fromToman(12_000),
    lineAllocations: [
      OrderPromotionLineAllocation.create({
        branchMenuItemId: 'bmi-1',
        allocatedDiscount: OrderMoney.fromToman(12_000),
      }),
    ],
  });

  const breakdown = OrderPricingBreakdown.create({
    pricingQuoteId: overrides?.pricingQuoteId ?? randomUUID(),
    isPolicyConfigured: true,
    itemsSubtotalInToman: 520_000,
    lineDiscountsTotalInToman: 48_000,
    orderDiscountsTotalInToman: 12_000,
    discountsTotalInToman: 60_000,
    discountedItemsSubtotalInToman: 460_000,
    chargesTotalInToman: 20_000,
    taxRateBps: 900,
    taxCalculationBasis:
      ORDER_TAX_CALCULATION_BASIS.SUBTOTAL_AND_TAXABLE_CHARGES,
    roundingMode: ORDER_ROUNDING_MODE.HALF_UP,
    taxableAmountInToman: 480_000,
    taxAmountInToman: 43_200,
    finalTotalInToman: 523_200,
    appliedCharges: [
      OrderAppliedCharge.create({
        code: 'PACKAGING',
        type: ORDER_CHARGE_TYPE.PACKAGING,
        label: 'Packaging Fee',
        amount: OrderMoney.fromToman(20_000),
        taxable: true,
      }),
    ],
    appliedPromotions: [promo1, promo2],
  });

  return Order.create({
    id: new UniqueId(orderId),
    branchSnapshot: OrderBranchSnapshot.create({
      branchId,
      organizationId: orgId,
      nameFa: 'شعبه ونک',
      nameEn: 'Vanak',
    }),
    customerId,
    placedByUserId: customerId,
    sourceCartId:
      overrides?.sourceCartId === undefined ? randomUUID() : overrides.sourceCartId,
    fulfillment: OrderFulfillmentDetails.create({
      type: fulfillmentType,
      deliveryAddress:
        fulfillmentType === ORDER_FULFILLMENT_TYPE.DELIVERY
          ? OrderDeliveryAddress.create({
              addressLine: 'Vanak Sq, No 42',
              city: 'Tehran',
              postalCode: '1991911111',
            })
          : null,
      contact: OrderCustomerContact.create({
        name: 'Reza',
        phoneNumber: '+989121234567',
      }),
    }),
    items: [item1, item2],
    pricingSnapshot: breakdown,
    promotionReservationKey: `order:${orderId}`,
    idempotencyKey:
      overrides?.idempotencyKey === undefined ? 'idem-1' : overrides.idempotencyKey,
    requestFingerprint:
      overrides?.requestFingerprint === undefined
        ? 'fp-1'
        : overrides.requestFingerprint,
    now: placedAt,
  });
}

describe('Order Persistence & Cross-Context Integration (PostgreSQL)', () => {
  let prisma: PrismaClient;
  let prismaService: PrismaService;
  let orderRepo: PrismaOrderRepository;
  let orderReadRepo: PrismaOrderReadRepository;
  let cartRepo: PrismaCartRepository;
  let cartCheckoutService: PrismaCartCheckoutService;
  let txRunner: PrismaTransactionRunner;
  let userLookup: PrismaIdentityAccessUserLookup;

  beforeEach(() => {
    prisma = infrastructure.database.client;
    prismaService = prisma as unknown as PrismaService;
    orderRepo = new PrismaOrderRepository(prismaService);
    orderReadRepo = new PrismaOrderReadRepository(prismaService);
    cartRepo = new PrismaCartRepository(prismaService);
    cartCheckoutService = new PrismaCartCheckoutService(cartRepo);
    txRunner = new PrismaTransactionRunner(prismaService);
    userLookup = new PrismaIdentityAccessUserLookup(prismaService);
  });

  it('persists full Order aggregate snapshot, enforces optimistic concurrency, and supports summary reads', async () => {
    const customerId = randomUUID();
    const orgId = randomUUID();
    const branchId = randomUUID();

    const order = buildRichOrder({
      customerId,
      organizationId: orgId,
      branchId,
      placedAt: new Date('2026-12-20T10:00:00.000Z'),
    });

    infrastructure.cleanup.add(async () => {
      await prisma.order.deleteMany({ where: { id: order.id } });
    });

    await orderRepo.save(order);

    const byId = await orderRepo.findById(order.id);
    const byNumber = await orderRepo.findByOrderNumber(order.orderNumber.value);
    const byIdem = await orderRepo.findByIdempotencyKey(customerId, 'idem-1');
    const byCart = await orderRepo.findBySourceCartId(order.sourceCartId!);

    expect(byId?.id).toBe(order.id);
    expect(byNumber?.id).toBe(order.id);
    expect(byIdem?.id).toBe(order.id);
    expect(byCart?.id).toBe(order.id);
    expect(byId?.items).toHaveLength(2);
    expect(byId?.pricingSnapshot.finalTotal.amountInToman).toBe(523_200);
    expect(byId?.pricingSnapshot.appliedPromotions).toHaveLength(2);
    expect(byId?.pricingSnapshot.appliedPromotions[0]?.lineAllocations).toHaveLength(1);
    expect(byId?.version).toBe(1);

    byId!.confirm({
      confirmedByUserId: 'staff-1',
      now: new Date('2026-12-20T10:02:00.000Z'),
    });
    await orderRepo.update(byId!, 1);

    const updated = await orderRepo.findById(order.id);
    expect(updated?.status).toBe(ORDER_STATUS.CONFIRMED);
    expect(updated?.promotionReservationStatus).toBe(
      ORDER_PROMOTION_RESERVATION_STATUS.REDEEMED,
    );
    expect(updated?.statusHistory).toHaveLength(2);
    expect(updated?.version).toBe(2);

    updated!.startPreparing({
      startedByUserId: 'staff-1',
      now: new Date('2026-12-20T10:04:00.000Z'),
    });
    await expect(orderRepo.update(updated!, 1)).rejects.toThrow(
      OrderConcurrencyConflictError,
    );

    const customerPage = await orderReadRepo.findCustomerOrdersPage({
      customerId,
      status: ORDER_STATUS.CONFIRMED,
      offset: 0,
      limit: 10,
    });
    expect(customerPage.totalItems).toBe(1);
    expect(customerPage.items[0]?.finalTotalInToman).toBe(523_200);

    const branchPage = await orderReadRepo.findBranchOrdersPage({
      organizationId: orgId,
      branchId,
      offset: 0,
      limit: 10,
    });
    expect(branchPage.totalItems).toBe(1);
  });

  it('enforces partial unique constraints for idempotency, sourceCartId, and pricingQuoteId plus SQL CHECK constraints', async () => {
    const customerId = randomUUID();
    const sharedCartId = randomUUID();
    const sharedQuoteId = randomUUID();

    const first = buildRichOrder({
      customerId,
      sourceCartId: sharedCartId,
      pricingQuoteId: sharedQuoteId,
      idempotencyKey: 'key-1',
      requestFingerprint: 'fp-1',
    });

    infrastructure.cleanup.add(async () => {
      await prisma.order.deleteMany({ where: { customerId } });
    });

    await orderRepo.save(first);

    await expect(
      orderRepo.save(
        buildRichOrder({
          customerId,
          sourceCartId: sharedCartId,
          pricingQuoteId: randomUUID(),
          idempotencyKey: 'key-2',
          requestFingerprint: 'fp-2',
        }),
      ),
    ).rejects.toThrow(DuplicateOrderCartError);

    await expect(
      orderRepo.save(
        buildRichOrder({
          customerId,
          sourceCartId: randomUUID(),
          pricingQuoteId: randomUUID(),
          idempotencyKey: 'key-1',
          requestFingerprint: 'fp-other',
        }),
      ),
    ).rejects.toThrow(DuplicateOrderIdempotencyError);

    await expect(
      orderRepo.save(
        buildRichOrder({
          customerId,
          sourceCartId: randomUUID(),
          pricingQuoteId: sharedQuoteId,
          idempotencyKey: 'key-3',
          requestFingerprint: 'fp-3',
        }),
      ),
    ).rejects.toThrow(DuplicateOrderQuoteError);

    // Null sourceCartId & null idempotencyKey allow multiple independent orders.
    await orderRepo.save(
      buildRichOrder({
        customerId,
        sourceCartId: null,
        pricingQuoteId: randomUUID(),
        idempotencyKey: null,
        requestFingerprint: null,
      }),
    );
    await orderRepo.save(
      buildRichOrder({
        customerId,
        sourceCartId: null,
        pricingQuoteId: randomUUID(),
        idempotencyKey: null,
        requestFingerprint: null,
      }),
    );

    // PostgreSQL CHECK constraint blocks malformed DELIVERY row without address directly at SQL layer.
    await expect(
      prisma.$executeRawUnsafe(`
        INSERT INTO "orders" (
          "id","orderNumber","organizationId","branchId","branchNameFa",
          "customerId","placedByUserId","pricingQuoteId","isPolicyConfigured",
          "fulfillmentType","currency","itemsSubtotalInToman","lineDiscountsTotalInToman",
          "orderDiscountsTotalInToman","discountsTotalInToman","discountedItemsSubtotalInToman",
          "chargesTotalInToman","taxRateBps","taxCalculationBasis","roundingMode",
          "taxableAmountInToman","taxAmountInToman","finalTotalInToman",
          "itemsCount","totalQuantity","placedAt","updatedAt"
        ) VALUES (
          '${randomUUID()}','ORD-20261220-23456789','org-1','branch-1','Branch',
          '${customerId}','${customerId}','${randomUUID()}',false,
          'DELIVERY','TOMAN',1000,0,0,0,1000,0,0,'ITEMS_SUBTOTAL','HALF_UP',
          1000,0,1000,1,1,NOW(),NOW()
        )
      `),
    ).rejects.toThrow();
  });

  it('commits Order save + Cart conversion atomically and rolls back completely on Cart concurrency conflict', async () => {
    const customerId = randomUUID();
    const branchId = randomUUID();
    const cart = Cart.create({
      owner: { type: CartOwnerType.CUSTOMER, customerId },
    });
    cart.addItem({ branchId, branchMenuItemId: 'bmi-1', quantity: 2 });

    await cartRepo.save(cart);

    infrastructure.cleanup.add(async () => {
      await prisma.order.deleteMany({ where: { customerId } });
      await prisma.cart.deleteMany({ where: { id: cart.id } });
    });

    await expect(
      cartCheckoutService.findCheckoutCartForCustomer({
        customerUserId: 'different-customer',
        cartId: cart.id,
      }),
    ).rejects.toThrow(CartCheckoutOwnerMismatchError);

    const staleOrder = buildRichOrder({
      customerId,
      branchId,
      sourceCartId: cart.id,
    });

    // Stale expectedVersion rolls back Order save atomically!
    await expect(
      txRunner.execute(async (tx) => {
        await orderRepo.save(staleOrder, tx);
        await cartCheckoutService.markCartAsConverted(
          {
            cartId: cart.id,
            customerUserId: customerId,
            orderId: staleOrder.id,
            expectedVersion: 999,
          },
          tx,
        );
      }),
    ).rejects.toThrow(CartCheckoutConcurrencyConflictError);

    expect(await orderRepo.findById(staleOrder.id)).toBeNull();
    expect((await cartRepo.findById(cart.id))?.status).toBe('ACTIVE');

    // Valid version commits Order + Cart.CONVERTED together atomically.
    const validOrder = buildRichOrder({
      customerId,
      branchId,
      sourceCartId: cart.id,
    });
    await txRunner.execute(async (tx) => {
      await orderRepo.save(validOrder, tx);
      await cartCheckoutService.markCartAsConverted(
        {
          cartId: cart.id,
          customerUserId: customerId,
          orderId: validOrder.id,
          expectedVersion: cart.version,
        },
        tx,
      );
    });

    const convertedCart = await cartRepo.findById(cart.id);
    expect(convertedCart?.status).toBe('CONVERTED');
    expect(convertedCart?.convertedToOrderId).toBe(validOrder.id);
    expect(await orderRepo.findById(validOrder.id)).not.toBeNull();
  });

  it('reads customer identity profile cleanly via IdentityAccessUserLookup contract', async () => {
    const userId = randomUUID();
    const email = `order-user-${userId}@example.com`;
    await prisma.user.create({
      data: {
        id: userId,
        email,
        emailVerifiedAt: new Date('2026-12-20T09:00:00.000Z'),
        displayName: 'Order Customer',
        phone: '+989120001122',
        status: 'ACTIVE',
      },
    });

    infrastructure.cleanup.add(async () => {
      await prisma.user.deleteMany({ where: { id: userId } });
    });

    const profile = await userLookup.findProfileById(userId);
    expect(profile).toEqual({
      id: userId,
      status: 'ACTIVE',
      displayName: 'Order Customer',
      phone: '+989120001122',
      email,
      emailVerified: true,
    });
  });
});
