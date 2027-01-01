import { createHash } from 'node:crypto';
import { Inject, Optional } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';

import {
  CLOCK,
  type Clock,
} from '../../../../../shared/application/ports/clock.port.js';
import {
  LOGGER_PORT,
  type LoggerPort,
} from '../../../../../shared/application/ports/logger.port.js';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../../../../shared/application/ports/transaction-runner.port.js';
import { UniqueId } from '../../../../../shared/domain/value-objects/unique-id.vo.js';
import { OrderItem } from '../../../domain/entities/order-item.entity.js';
import { Order } from '../../../domain/entities/order.entity.js';
import { OrderAppliedCharge } from '../../../domain/value-objects/order-applied-charge.vo.js';
import {
  OrderAppliedPromotionSnapshot,
  OrderPromotionLineAllocation,
} from '../../../domain/value-objects/order-applied-promotion.vo.js';
import { OrderBranchSnapshot } from '../../../domain/value-objects/order-branch-snapshot.vo.js';
import { OrderCustomerContact } from '../../../domain/value-objects/order-customer-contact.vo.js';
import { OrderDeliveryAddress } from '../../../domain/value-objects/order-delivery-address.vo.js';
import { OrderFulfillmentDetails } from '../../../domain/value-objects/order-fulfillment-details.vo.js';
import { OrderItemPricing } from '../../../domain/value-objects/order-item-pricing.vo.js';
import { OrderMoney } from '../../../domain/value-objects/order-money.vo.js';
import { OrderNumber } from '../../../domain/value-objects/order-number.vo.js';
import { OrderPricingBreakdown } from '../../../domain/value-objects/order-pricing-breakdown.vo.js';
import { OrderQuantity } from '../../../domain/value-objects/order-quantity.vo.js';
import { OrderBranchNotActiveError } from '../../errors/order-branch-not-active.error.js';
import { OrderBranchNotFoundError } from '../../errors/order-branch-not-found.error.js';
import { OrderCartAlreadyConvertedError } from '../../errors/order-cart-already-converted.error.js';
import { OrderCartBranchMismatchError } from '../../errors/order-cart-branch-mismatch.error.js';
import { OrderCartEmptyError } from '../../errors/order-cart-empty.error.js';
import { OrderCartNotActiveError } from '../../errors/order-cart-not-active.error.js';
import { OrderCartNotFoundError } from '../../errors/order-cart-not-found.error.js';
import { OrderCartOwnerMismatchError } from '../../errors/order-cart-owner-mismatch.error.js';
import { OrderCheckoutPriceChangedError } from '../../errors/order-checkout-price-changed.error.js';
import { OrderConcurrencyConflictAppError } from '../../errors/order-concurrency-conflict.error.js';
import { OrderCustomerNotActiveError } from '../../errors/order-customer-not-active.error.js';
import { OrderIdempotencyConflictError } from '../../errors/order-idempotency-conflict.error.js';
import { OrderMenuItemUnavailableError } from '../../errors/order-menu-item-unavailable.error.js';
import { OrderPricingQuoteInvalidError } from '../../errors/order-pricing-quote-invalid.error.js';
import { OrderReadModelMapper } from '../../mappers/order-read-model.mapper.js';
import {
  ORDER_CART_PORT,
  OrderCartConcurrencyConflictPortError,
  OrderCartInvalidStatePortError,
  OrderCartOwnerMismatchPortError,
  type OrderCartPort,
  type OrderCheckoutCartSnapshot,
} from '../../ports/order-cart.port.js';
import {
  ORDER_CUSTOMER_PORT,
  type OrderCustomerPort,
} from '../../ports/order-customer.port.js';
import {
  ORDER_MENU_READ_PORT,
  type OrderMenuReadPort,
  type OrderMenuSnapshotResult,
} from '../../ports/order-menu-read.port.js';
import {
  ORDER_NOTIFICATION_PORT,
  type OrderNotificationPort,
} from '../../ports/order-notification.port.js';
import {
  ORDER_PRICING_PORT,
  type IssuedOrderPricingQuote,
  type OrderPricingPort,
} from '../../ports/order-pricing.port.js';
import {
  ORDER_PROMOTION_PORT,
  type OrderPromotionPort,
} from '../../ports/order-promotion.port.js';
import {
  DuplicateOrderCartError,
  DuplicateOrderIdempotencyError,
  ORDER_REPOSITORY_PORT,
  type OrderRepository,
} from '../../ports/order.repository.port.js';
import type { OrderDetailReadModel } from '../../read-models/order.read-model.js';
import { PlaceOrderFromCartCommand } from './place-order-from-cart.command.js';

export const ORDER_CHECKOUT_POLICY = Symbol('ORDER_CHECKOUT_POLICY');

export interface OrderCheckoutPolicyConfig {
  readonly promotionReservationTtlSeconds: number;
}

const DEFAULT_CHECKOUT_POLICY: OrderCheckoutPolicyConfig = {
  promotionReservationTtlSeconds: 900,
};

function normalizeNullableText(value?: string | null): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeCouponCodes(codes?: readonly string[]): readonly string[] {
  if (!codes || codes.length === 0) {
    return [];
  }

  const normalizedSet = new Set<string>();
  for (const raw of codes) {
    const trimmed = raw.trim().toUpperCase();
    if (trimmed.length > 0) {
      normalizedSet.add(trimmed);
    }
  }
  return [...normalizedSet].sort();
}

@CommandHandler(PlaceOrderFromCartCommand)
export class PlaceOrderFromCartHandler
  implements ICommandHandler<PlaceOrderFromCartCommand, OrderDetailReadModel>
{
  private readonly checkoutPolicy: OrderCheckoutPolicyConfig;

  constructor(
    @Inject(ORDER_REPOSITORY_PORT)
    private readonly orderRepository: OrderRepository,
    @Inject(ORDER_CART_PORT)
    private readonly cartPort: OrderCartPort,
    @Inject(ORDER_MENU_READ_PORT)
    private readonly menuReadPort: OrderMenuReadPort,
    @Inject(ORDER_PRICING_PORT)
    private readonly pricingPort: OrderPricingPort,
    @Inject(ORDER_PROMOTION_PORT)
    private readonly promotionPort: OrderPromotionPort,
    @Inject(ORDER_CUSTOMER_PORT)
    private readonly customerPort: OrderCustomerPort,
    @Inject(ORDER_NOTIFICATION_PORT)
    private readonly notificationPort: OrderNotificationPort,
    @Inject(TRANSACTION_RUNNER)
    private readonly transactionRunner: TransactionRunner,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
    @Optional()
    @Inject(ORDER_CHECKOUT_POLICY)
    checkoutPolicy?: OrderCheckoutPolicyConfig,
  ) {
    this.checkoutPolicy = checkoutPolicy ?? DEFAULT_CHECKOUT_POLICY;
  }

  async execute(
    command: PlaceOrderFromCartCommand,
  ): Promise<OrderDetailReadModel> {
    const customerId = command.input.customerId.trim();
    const placedByUserId = command.input.placedByUserId.trim();
    const requestedCartId = normalizeNullableText(command.input.cartId);
    const expectedBranchId = normalizeNullableText(
      command.input.expectedBranchId,
    );
    const idempotencyKey = normalizeNullableText(command.input.idempotencyKey);
    const normalizedCoupons = normalizeCouponCodes(command.input.couponCodes);

    const requestFingerprint =
      idempotencyKey !== null
        ? this.computeRequestFingerprint({
            customerId,
            cartId: requestedCartId,
            expectedBranchId,
            fulfillmentType: command.input.fulfillmentType,
            deliveryAddress: command.input.deliveryAddress ?? null,
            tableNumber: normalizeNullableText(command.input.tableNumber),
            customerNote: normalizeNullableText(command.input.customerNote),
            contactName: normalizeNullableText(command.input.contactName),
            contactPhone: normalizeNullableText(command.input.contactPhone),
            couponCodes: normalizedCoupons,
            expectedFinalTotalInToman:
              command.input.expectedFinalTotalInToman === undefined
                ? undefined
                : command.input.expectedFinalTotalInToman,
          })
        : null;

    if (idempotencyKey !== null) {
      const existingOrder = await this.orderRepository.findByIdempotencyKey(
        customerId,
        idempotencyKey,
      );
      if (existingOrder) {
        if (existingOrder.requestFingerprint !== requestFingerprint) {
          throw new OrderIdempotencyConflictError(idempotencyKey);
        }
        return OrderReadModelMapper.toDetailReadModel(existingOrder);
      }
    }

    const customer = await this.customerPort.findCustomerById(customerId);
    if (!customer || customer.status !== 'ACTIVE') {
      throw new OrderCustomerNotActiveError(customerId);
    }

    const deliveryAddressInput = command.input.deliveryAddress ?? null;
    const deliveryAddress = deliveryAddressInput
      ? OrderDeliveryAddress.create({
          addressLine: deliveryAddressInput.addressLine,
          city: deliveryAddressInput.city,
          postalCode: deliveryAddressInput.postalCode,
          unit: deliveryAddressInput.unit,
          deliveryNotes: deliveryAddressInput.deliveryNotes,
        })
      : null;

    const contact = OrderCustomerContact.create({
      name: normalizeNullableText(command.input.contactName) ?? customer.displayName,
      phoneNumber:
        normalizeNullableText(command.input.contactPhone) ?? customer.phone,
    });

    const fulfillment = OrderFulfillmentDetails.create({
      type: command.input.fulfillmentType,
      deliveryAddress,
      tableNumber: command.input.tableNumber,
      customerNote: command.input.customerNote,
      contact,
    });

    const cart = await this.loadValidatedCart({
      customerId,
      requestedCartId,
      expectedBranchId,
    });
    const cartBranchId = cart.branchId;
    if (!cartBranchId) {
      throw new OrderCartEmptyError(cart.cartId);
    }

    const menuSnapshot = await this.loadValidatedMenuSnapshot(
      cart,
      cartBranchId,
    );
    const branchSummary = menuSnapshot.branch!;

    const orderId = new UniqueId();
    const reservationKey = `order:${orderId.getValue()}`;
    const quote = await this.pricingPort.issueOrderQuote({
      branchId: cartBranchId,
      cartId: cart.cartId,
      requestedByUserId: customer.id,
      idempotencyKey: `order-attempt:${orderId.getValue()}`,
      fulfillmentType: fulfillment.type,
      couponCodes: normalizedCoupons.length > 0 ? normalizedCoupons : undefined,
      usageReservation: {
        reservationKey,
        referenceType: 'ORDER',
        referenceId: orderId.getValue(),
        ttlSeconds: this.checkoutPolicy.promotionReservationTtlSeconds,
      },
      items: cart.items.map((item) => ({
        branchMenuItemId: item.branchMenuItemId,
        quantity: item.quantity,
      })),
    });

    if (
      command.input.expectedFinalTotalInToman !== undefined &&
      command.input.expectedFinalTotalInToman !== null &&
      quote.finalTotalInToman !== command.input.expectedFinalTotalInToman
    ) {
      await this.compensatePromotionReservation({
        organizationId: branchSummary.organizationId,
        customerId: customer.id,
        usageReservationKey: quote.usageReservationKey,
        reason: 'CHECKOUT_PRICE_CHANGED',
      });

      throw new OrderCheckoutPriceChangedError({
        expectedFinalTotalInToman: command.input.expectedFinalTotalInToman,
        actualFinalTotalInToman: quote.finalTotalInToman,
      });
    }

    try {
      const now = this.clock.now();
      const order = this.assembleOrder({
        orderId,
        now,
        customerId: customer.id,
        placedByUserId,
        cart,
        cartBranchId,
        menuSnapshot,
        fulfillment,
        quote,
        idempotencyKey,
        requestFingerprint,
      });

      await this.transactionRunner.execute(async (tx) => {
        await this.orderRepository.save(order, tx);
        await this.cartPort.markCartConverted(
          {
            cartId: cart.cartId,
            customerUserId: customer.id,
            orderId: order.id,
            expectedVersion: cart.version,
          },
          tx,
        );

        if (customer.email && customer.emailVerified) {
          await this.notificationPort.enqueueOrderNotification(
            {
              eventType: 'ORDER_PLACED',
              orderId: order.id,
              orderNumber: order.orderNumber.value,
              organizationId: order.organizationId,
              branchId: order.branchId,
              branchNameFa: order.branchSnapshot.nameFa,
              customerId: order.customerId,
              recipientEmail: customer.email,
              customerName: order.fulfillment.contact.name,
              fulfillmentType: order.fulfillment.type,
              finalTotalInToman:
                order.pricingSnapshot.finalTotal.amountInToman,
              occurredAt: now,
            },
            tx,
          );
        }
      });

      order.pullDomainEvents();

      this.logger.info('Order placed from cart', {
        orderId: order.id,
        orderNumber: order.orderNumber.value,
        organizationId: order.organizationId,
        branchId: order.branchId,
        customerId: order.customerId,
        sourceCartId: order.sourceCartId,
        pricingQuoteId: order.pricingSnapshot.pricingQuoteId,
        finalTotalInToman: order.pricingSnapshot.finalTotal.amountInToman,
      });

      return OrderReadModelMapper.toDetailReadModel(order);
    } catch (error) {
      await this.compensatePromotionReservation({
        organizationId: branchSummary.organizationId,
        customerId: customer.id,
        usageReservationKey: quote.usageReservationKey,
        reason: 'ORDER_CREATION_FAILED',
      });

      // PostgreSQL checks unique indexes in index creation order, so a concurrent identical
      // retry might raise DuplicateOrderCartError before DuplicateOrderIdempotencyError.
      if (
        idempotencyKey !== null &&
        (error instanceof DuplicateOrderIdempotencyError ||
          error instanceof DuplicateOrderCartError ||
          error instanceof OrderCartInvalidStatePortError ||
          error instanceof OrderCartConcurrencyConflictPortError)
      ) {
        const winner = await this.orderRepository.findByIdempotencyKey(
          customerId,
          idempotencyKey,
        );
        if (winner) {
          if (winner.requestFingerprint !== requestFingerprint) {
            throw new OrderIdempotencyConflictError(idempotencyKey);
          }
          return OrderReadModelMapper.toDetailReadModel(winner);
        }
      }

      if (error instanceof DuplicateOrderCartError) {
        const existingForCart = await this.orderRepository.findBySourceCartId(
          cart.cartId,
        );
        throw new OrderCartAlreadyConvertedError(
          cart.cartId,
          existingForCart?.id ?? null,
        );
      }

      if (error instanceof OrderCartConcurrencyConflictPortError) {
        throw new OrderConcurrencyConflictAppError(cart.cartId);
      }

      if (error instanceof OrderCartInvalidStatePortError) {
        if (error.status === 'CONVERTED') {
          const existingForCart =
            await this.orderRepository.findBySourceCartId(cart.cartId);
          throw new OrderCartAlreadyConvertedError(
            cart.cartId,
            existingForCart?.id ?? null,
          );
        }
        throw new OrderCartNotActiveError(cart.cartId, error.status);
      }

      throw error;
    }
  }

  private async loadValidatedCart(input: {
    readonly customerId: string;
    readonly requestedCartId: string | null;
    readonly expectedBranchId: string | null;
  }): Promise<OrderCheckoutCartSnapshot> {
    let cart: OrderCheckoutCartSnapshot | null;
    try {
      cart = await this.cartPort.findCheckoutCartForCustomer({
        customerUserId: input.customerId,
        cartId: input.requestedCartId,
      });
    } catch (error) {
      if (error instanceof OrderCartOwnerMismatchPortError) {
        throw new OrderCartOwnerMismatchError(error.cartId);
      }
      throw error;
    }

    if (!cart) {
      throw new OrderCartNotFoundError(input.requestedCartId);
    }

    if (cart.status === 'CONVERTED') {
      throw new OrderCartAlreadyConvertedError(
        cart.cartId,
        cart.convertedToOrderId,
      );
    }

    if (cart.status !== 'ACTIVE') {
      throw new OrderCartNotActiveError(cart.cartId, cart.status);
    }

    if (!cart.branchId || cart.items.length === 0) {
      throw new OrderCartEmptyError(cart.cartId);
    }

    if (
      input.expectedBranchId !== null &&
      input.expectedBranchId !== cart.branchId
    ) {
      throw new OrderCartBranchMismatchError(
        input.expectedBranchId,
        cart.branchId,
      );
    }

    return cart;
  }

  private async loadValidatedMenuSnapshot(
    cart: OrderCheckoutCartSnapshot,
    cartBranchId: string,
  ): Promise<OrderMenuSnapshotResult> {
    const snapshot = await this.menuReadPort.loadBranchItemsSnapshot({
      branchId: cartBranchId,
      branchMenuItemIds: cart.items.map((item) => item.branchMenuItemId),
    });

    if (!snapshot.branch) {
      throw new OrderBranchNotFoundError(cartBranchId);
    }

    if (
      snapshot.branch.organizationStatus !== 'ACTIVE' ||
      snapshot.branch.branchStatus !== 'ACTIVE'
    ) {
      throw new OrderBranchNotActiveError(cartBranchId);
    }

    for (const cartItem of cart.items) {
      const menuItem = snapshot.itemsByBranchMenuItemId.get(
        cartItem.branchMenuItemId,
      );
      if (!menuItem) {
        throw new OrderMenuItemUnavailableError(
          cartItem.branchMenuItemId,
          'OFFERING_NOT_FOUND',
        );
      }

      if (!menuItem.isOrderable) {
        throw new OrderMenuItemUnavailableError(
          cartItem.branchMenuItemId,
          menuItem.unavailableReason ?? 'NOT_ORDERABLE',
        );
      }
    }

    return snapshot;
  }

  private assembleOrder(input: {
    readonly orderId: UniqueId;
    readonly now: Date;
    readonly customerId: string;
    readonly placedByUserId: string;
    readonly cart: OrderCheckoutCartSnapshot;
    readonly cartBranchId: string;
    readonly menuSnapshot: OrderMenuSnapshotResult;
    readonly fulfillment: OrderFulfillmentDetails;
    readonly quote: IssuedOrderPricingQuote;
    readonly idempotencyKey: string | null;
    readonly requestFingerprint: string | null;
  }): Order {
    const branch = input.menuSnapshot.branch;
    if (!branch) {
      throw new OrderBranchNotFoundError(input.cartBranchId);
    }

    if (
      input.quote.branchId !== input.cartBranchId ||
      input.quote.organizationId !== branch.organizationId
    ) {
      throw new OrderPricingQuoteInvalidError(
        'Issued price quote scope does not match cart branch and organization.',
      );
    }

    if (input.quote.fulfillmentType !== input.fulfillment.type) {
      throw new OrderPricingQuoteInvalidError(
        `Issued price quote fulfillment type "${input.quote.fulfillmentType}" does not match requested fulfillment type "${input.fulfillment.type}".`,
      );
    }

    if (input.quote.lines.length !== input.cart.items.length) {
      throw new OrderPricingQuoteInvalidError(
        'Issued price quote line count does not match cart items.',
      );
    }

    const quoteLineByOfferingId = new Map(
      input.quote.lines.map((line) => [line.branchMenuItemId, line]),
    );

    const orderItems = input.cart.items.map((cartItem, lineOrder) => {
      const menuItem = input.menuSnapshot.itemsByBranchMenuItemId.get(
        cartItem.branchMenuItemId,
      );
      const quoteLine = quoteLineByOfferingId.get(cartItem.branchMenuItemId);
      if (!menuItem || !quoteLine) {
        throw new OrderPricingQuoteInvalidError(
          `Missing menu or quote data for branchMenuItem "${cartItem.branchMenuItemId}".`,
        );
      }

      if (
        !quoteLine.isOrderable ||
        !quoteLine.includedInSubtotal ||
        quoteLine.basePriceInToman === null ||
        quoteLine.effectiveUnitPriceInToman === null ||
        quoteLine.priceSource === null ||
        quoteLine.lineTotalInToman === null ||
        quoteLine.lineDiscountTotalInToman === null ||
        quoteLine.orderDiscountAllocatedInToman === null ||
        quoteLine.totalDiscountInToman === null ||
        quoteLine.discountedLineTotalInToman === null
      ) {
        throw new OrderMenuItemUnavailableError(
          cartItem.branchMenuItemId,
          quoteLine.unavailableReason ?? 'NOT_ORDERABLE',
        );
      }

      const quantity = OrderQuantity.create(cartItem.quantity);
      return OrderItem.create({
        lineOrder,
        branchMenuItemId: cartItem.branchMenuItemId,
        menuItemId: menuItem.menuItemId,
        nameFa: menuItem.nameFa,
        nameEn: menuItem.nameEn,
        imageId: menuItem.imageId,
        quantity,
        pricing: OrderItemPricing.create({
          basePriceInToman: quoteLine.basePriceInToman,
          branchOverridePriceInToman: quoteLine.branchOverridePriceInToman,
          effectiveUnitPriceInToman: quoteLine.effectiveUnitPriceInToman,
          priceSource: quoteLine.priceSource,
          quantity,
          lineTotalInToman: quoteLine.lineTotalInToman,
          lineDiscountTotalInToman: quoteLine.lineDiscountTotalInToman,
          orderDiscountAllocatedInToman: quoteLine.orderDiscountAllocatedInToman,
          totalDiscountInToman: quoteLine.totalDiscountInToman,
          discountedLineTotalInToman: quoteLine.discountedLineTotalInToman,
        }),
      });
    });

    const appliedCharges = input.quote.appliedCharges.map((charge) =>
      OrderAppliedCharge.create({
        code: charge.code,
        type: charge.type,
        label: charge.label,
        amount: OrderMoney.fromToman(charge.amountInToman, input.quote.currency),
        taxable: charge.taxable,
      }),
    );

    const appliedPromotions = input.quote.appliedPromotions.map((promo) =>
      OrderAppliedPromotionSnapshot.create({
        promotionId: promo.promotionId,
        promotionName: promo.promotionName,
        promotionVersion: promo.promotionVersion,
        campaignId: promo.campaignId,
        campaignName: promo.campaignName,
        activationSource: promo.activationSource,
        couponId: promo.couponId,
        couponCode: promo.couponCode,
        targetType: promo.targetType,
        effectType: promo.effectType,
        percentageBps: promo.percentageBps,
        fixedAmountInToman: promo.fixedAmountInToman,
        applicationBasis: promo.applicationBasis,
        maxDiscountAmountInToman: promo.maxDiscountAmountInToman,
        priority: promo.priority,
        stackingMode: promo.stackingMode,
        exclusivityGroup: promo.exclusivityGroup,
        discountAmount: OrderMoney.fromToman(
          promo.discountAmountInToman,
          input.quote.currency,
        ),
        lineAllocations: promo.lineAllocations.map((allocation) =>
          OrderPromotionLineAllocation.create({
            branchMenuItemId: allocation.branchMenuItemId,
            allocatedDiscount: OrderMoney.fromToman(
              allocation.allocatedDiscountInToman,
              input.quote.currency,
            ),
          }),
        ),
      }),
    );

    const pricingSnapshot = OrderPricingBreakdown.create({
      pricingQuoteId: input.quote.quoteId,
      isPolicyConfigured: input.quote.isPolicyConfigured,
      currency: input.quote.currency,
      itemsSubtotalInToman: input.quote.itemsSubtotalInToman,
      lineDiscountsTotalInToman: input.quote.lineDiscountsTotalInToman,
      orderDiscountsTotalInToman: input.quote.orderDiscountsTotalInToman,
      discountsTotalInToman: input.quote.discountsTotalInToman,
      discountedItemsSubtotalInToman:
        input.quote.discountedItemsSubtotalInToman,
      chargesTotalInToman: input.quote.chargesTotalInToman,
      taxRateBps: input.quote.taxRateBps,
      taxCalculationBasis: input.quote.taxCalculationBasis,
      roundingMode: input.quote.roundingMode,
      taxableAmountInToman: input.quote.taxableAmountInToman,
      taxAmountInToman: input.quote.taxAmountInToman,
      finalTotalInToman: input.quote.finalTotalInToman,
      appliedCharges,
      appliedPromotions,
    });

    return Order.create({
      id: input.orderId,
      orderNumber: OrderNumber.generate(input.now),
      branchSnapshot: OrderBranchSnapshot.create({
        branchId: branch.branchId,
        organizationId: branch.organizationId,
        nameFa: branch.nameFa,
        nameEn: branch.nameEn,
      }),
      customerId: input.customerId,
      placedByUserId: input.placedByUserId,
      sourceCartId: input.cart.cartId,
      fulfillment: input.fulfillment,
      items: orderItems,
      pricingSnapshot,
      promotionReservationKey: input.quote.usageReservationKey,
      idempotencyKey: input.idempotencyKey,
      requestFingerprint: input.requestFingerprint,
      now: input.now,
    });
  }

  private async compensatePromotionReservation(input: {
    readonly organizationId: string;
    readonly customerId: string;
    readonly usageReservationKey: string | null;
    readonly reason: string;
  }): Promise<void> {
    if (!input.usageReservationKey) {
      return;
    }

    try {
      await this.promotionPort.releaseReservations({
        organizationId: input.organizationId,
        reservationKey: input.usageReservationKey,
        customerId: input.customerId,
        reason: input.reason,
        now: this.clock.now(),
      });
    } catch (releaseError) {
      this.logger.error(
        'Failed to release promotion reservation during checkout failure compensation',
        {
          organizationId: input.organizationId,
          customerId: input.customerId,
          reservationKey: input.usageReservationKey,
          err:
            releaseError instanceof Error
              ? releaseError.message
              : String(releaseError),
        },
      );
    }
  }

  private computeRequestFingerprint(input: {
    readonly customerId: string;
    readonly cartId: string | null;
    readonly expectedBranchId: string | null;
    readonly fulfillmentType: string;
    readonly deliveryAddress: {
      readonly addressLine: string;
      readonly city?: string | null;
      readonly postalCode?: string | null;
      readonly unit?: string | null;
      readonly deliveryNotes?: string | null;
    } | null;
    readonly tableNumber: string | null;
    readonly customerNote: string | null;
    readonly contactName: string | null;
    readonly contactPhone: string | null;
    readonly couponCodes: readonly string[];
    readonly expectedFinalTotalInToman?: number | null;
  }): string {
    const canonical: Record<string, unknown> = {
      customerId: input.customerId,
      cartId: input.cartId,
      expectedBranchId: input.expectedBranchId,
      fulfillmentType: input.fulfillmentType,
      deliveryAddress: input.deliveryAddress
        ? {
            addressLine: input.deliveryAddress.addressLine.trim(),
            city: normalizeNullableText(input.deliveryAddress.city),
            postalCode: normalizeNullableText(input.deliveryAddress.postalCode),
            unit: normalizeNullableText(input.deliveryAddress.unit),
            deliveryNotes: normalizeNullableText(
              input.deliveryAddress.deliveryNotes,
            ),
          }
        : null,
      tableNumber: input.tableNumber,
      customerNote: input.customerNote,
      contactName: input.contactName,
      contactPhone: input.contactPhone,
      couponCodes: input.couponCodes,
    };

    if (input.expectedFinalTotalInToman !== undefined) {
      canonical.expectedFinalTotalInToman = input.expectedFinalTotalInToman;
    }

    return createHash('sha256')
      .update(JSON.stringify(canonical))
      .digest('hex');
  }
}
