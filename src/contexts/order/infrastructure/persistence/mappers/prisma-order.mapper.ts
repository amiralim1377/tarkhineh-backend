import type { Prisma } from '../../../../../generated/prisma/client.js';
import { UniqueId } from '../../../../../shared/domain/value-objects/unique-id.vo.js';
import type { OrderSummaryReadModel } from '../../../application/read-models/order.read-model.js';
import { OrderItem } from '../../../domain/entities/order-item.entity.js';
import { Order } from '../../../domain/entities/order.entity.js';
import { InvalidOrderDataError } from '../../../domain/errors/invalid-order-data.error.js';
import { OrderCalculationOverflowError } from '../../../domain/errors/order-calculation-overflow.error.js';
import { ORDER_ERROR_CODE } from '../../../domain/errors/order-error-code.js';
import { OrderAppliedCharge } from '../../../domain/value-objects/order-applied-charge.vo.js';
import {
  OrderAppliedPromotionSnapshot,
  OrderPromotionLineAllocation,
} from '../../../domain/value-objects/order-applied-promotion.vo.js';
import { OrderBranchSnapshot } from '../../../domain/value-objects/order-branch-snapshot.vo.js';
import { OrderCancellationDetails } from '../../../domain/value-objects/order-cancellation-details.vo.js';
import { OrderCustomerContact } from '../../../domain/value-objects/order-customer-contact.vo.js';
import { OrderDeliveryAddress } from '../../../domain/value-objects/order-delivery-address.vo.js';
import { OrderFulfillmentDetails } from '../../../domain/value-objects/order-fulfillment-details.vo.js';
import { OrderItemPricing } from '../../../domain/value-objects/order-item-pricing.vo.js';
import { OrderMoney } from '../../../domain/value-objects/order-money.vo.js';
import { OrderNumber } from '../../../domain/value-objects/order-number.vo.js';
import { OrderPricingBreakdown } from '../../../domain/value-objects/order-pricing-breakdown.vo.js';
import { OrderQuantity } from '../../../domain/value-objects/order-quantity.vo.js';
import { OrderStatusHistoryEntry } from '../../../domain/value-objects/order-status-history-entry.vo.js';

export const ORDER_AGGREGATE_INCLUDE = {
  items: {
    orderBy: { lineOrder: 'asc' },
  },
  appliedCharges: {
    orderBy: { sortOrder: 'asc' },
  },
  appliedPromotions: {
    orderBy: { sortOrder: 'asc' },
    include: {
      lineAllocations: {
        orderBy: { branchMenuItemId: 'asc' },
      },
    },
  },
  statusHistory: {
    orderBy: { sequence: 'asc' },
  },
} as const satisfies Prisma.OrderInclude;

export type PrismaOrderWithRelations = Prisma.OrderGetPayload<{
  include: typeof ORDER_AGGREGATE_INCLUDE;
}>;

export const ORDER_SUMMARY_SELECT = {
  id: true,
  orderNumber: true,
  organizationId: true,
  branchId: true,
  branchNameFa: true,
  branchNameEn: true,
  customerId: true,
  status: true,
  paymentStatus: true,
  paidAt: true,
  fulfillmentType: true,
  itemsCount: true,
  totalQuantity: true,
  finalTotalInToman: true,
  currency: true,
  placedAt: true,
  updatedAt: true,
  version: true,
} as const satisfies Prisma.OrderSelect;

export type PrismaOrderSummaryRow = Prisma.OrderGetPayload<{
  select: typeof ORDER_SUMMARY_SELECT;
}>;

const MAX_SAFE_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);

function toSafeNumberFromBigInt(value: bigint, fieldName: string): number {
  if (value < 0n) {
    throw new InvalidOrderDataError(
      ORDER_ERROR_CODE.MONEY_INVALID,
      `Persisted order field "${fieldName}" cannot be negative.`,
    );
  }
  if (value > MAX_SAFE_BIGINT) {
    throw new OrderCalculationOverflowError(fieldName);
  }
  return Number(value);
}

function toNullableSafeNumberFromBigInt(
  value: bigint | null,
  fieldName: string,
): number | null {
  return value === null ? null : toSafeNumberFromBigInt(value, fieldName);
}

export class PrismaOrderMapper {
  static toDomain(record: PrismaOrderWithRelations): Order {
    const currency = record.currency;

    const items = record.items.map((item) => {
      const quantity = OrderQuantity.create(item.quantity);
      return OrderItem.reconstitute({
        id: new UniqueId(item.id),
        lineOrder: item.lineOrder,
        branchMenuItemId: item.branchMenuItemId,
        menuItemId: item.menuItemId,
        nameFa: item.nameFa,
        nameEn: item.nameEn,
        imageId: item.imageId,
        quantity,
        pricing: OrderItemPricing.create({
          basePriceInToman: toSafeNumberFromBigInt(
            item.basePriceInToman,
            'basePriceInToman',
          ),
          branchOverridePriceInToman: toNullableSafeNumberFromBigInt(
            item.branchOverridePriceInToman,
            'branchOverridePriceInToman',
          ),
          effectiveUnitPriceInToman: toSafeNumberFromBigInt(
            item.effectiveUnitPriceInToman,
            'effectiveUnitPriceInToman',
          ),
          priceSource: item.priceSource,
          quantity,
          lineTotalInToman: toSafeNumberFromBigInt(
            item.lineTotalInToman,
            'lineTotalInToman',
          ),
          lineDiscountTotalInToman: toSafeNumberFromBigInt(
            item.lineDiscountTotalInToman,
            'lineDiscountTotalInToman',
          ),
          orderDiscountAllocatedInToman: toSafeNumberFromBigInt(
            item.orderDiscountAllocatedInToman,
            'orderDiscountAllocatedInToman',
          ),
          totalDiscountInToman: toSafeNumberFromBigInt(
            item.totalDiscountInToman,
            'totalDiscountInToman',
          ),
          discountedLineTotalInToman: toSafeNumberFromBigInt(
            item.discountedLineTotalInToman,
            'discountedLineTotalInToman',
          ),
        }),
      });
    });

    const appliedCharges = record.appliedCharges.map((charge) =>
      OrderAppliedCharge.create({
        code: charge.code,
        type: charge.type,
        label: charge.label,
        amount: OrderMoney.fromBigIntToman(
          charge.amountInToman,
          'chargeAmount',
          currency,
        ),
        taxable: charge.taxable,
      }),
    );

    const appliedPromotions = record.appliedPromotions.map((promotion) =>
      OrderAppliedPromotionSnapshot.create({
        promotionId: promotion.promotionId,
        promotionName: promotion.promotionName,
        promotionVersion: promotion.promotionVersion,
        campaignId: promotion.campaignId,
        campaignName: promotion.campaignName,
        activationSource: promotion.activationSource,
        couponId: promotion.couponId,
        couponCode: promotion.couponCode,
        targetType: promotion.targetType,
        effectType: promotion.effectType,
        percentageBps: promotion.percentageBps,
        fixedAmountInToman: toNullableSafeNumberFromBigInt(
          promotion.fixedAmountInToman,
          'fixedAmountInToman',
        ),
        applicationBasis: promotion.applicationBasis,
        maxDiscountAmountInToman: toNullableSafeNumberFromBigInt(
          promotion.maxDiscountAmountInToman,
          'maxDiscountAmountInToman',
        ),
        priority: promotion.priority,
        stackingMode: promotion.stackingMode,
        exclusivityGroup: promotion.exclusivityGroup,
        discountAmount: OrderMoney.fromBigIntToman(
          promotion.discountAmountInToman,
          'promotionDiscountAmount',
          currency,
        ),
        lineAllocations: promotion.lineAllocations.map((allocation) =>
          OrderPromotionLineAllocation.create({
            branchMenuItemId: allocation.branchMenuItemId,
            allocatedDiscount: OrderMoney.fromBigIntToman(
              allocation.allocatedDiscountInToman,
              'allocatedDiscountInToman',
              currency,
            ),
          }),
        ),
      }),
    );

    const deliveryAddress =
      record.deliveryAddressLine !== null
        ? OrderDeliveryAddress.create({
            addressLine: record.deliveryAddressLine,
            city: record.deliveryCity,
            postalCode: record.deliveryPostalCode,
            unit: record.deliveryUnit,
            deliveryNotes: record.deliveryNotes,
          })
        : null;

    const fulfillment = OrderFulfillmentDetails.create({
      type: record.fulfillmentType,
      deliveryAddress,
      tableNumber: record.tableNumber,
      customerNote: record.customerNote,
      contact: OrderCustomerContact.create({
        name: record.contactName,
        phoneNumber: record.contactPhone,
      }),
    });

    const cancellation =
      record.cancelledByActorType !== null ||
      record.cancellationReason !== null ||
      record.cancelledAt !== null
        ? OrderCancellationDetails.create({
            cancelledByActorType: record.cancelledByActorType!,
            cancelledByUserId: record.cancelledByUserId,
            cancellationCategory: record.cancellationCategory ?? null,
            reason: record.cancellationReason ?? '',
            cancelledAt: record.cancelledAt!,
          })
        : null;

    const statusHistory = record.statusHistory.map((entry) =>
      OrderStatusHistoryEntry.create({
        fromStatus: entry.fromStatus,
        toStatus: entry.toStatus,
        changedByActorType: entry.changedByActorType,
        changedByUserId: entry.changedByUserId,
        reason: entry.reason,
        occurredAt: entry.occurredAt,
      }),
    );

    return Order.reconstitute({
      id: new UniqueId(record.id),
      orderNumber: OrderNumber.fromString(record.orderNumber),
      branchSnapshot: OrderBranchSnapshot.create({
        branchId: record.branchId,
        organizationId: record.organizationId,
        nameFa: record.branchNameFa,
        nameEn: record.branchNameEn,
      }),
      customerId: record.customerId,
      placedByUserId: record.placedByUserId,
      sourceCartId: record.sourceCartId,
      status: record.status,
      paymentStatus: record.paymentStatus,
      paidAt: record.paidAt,
      fulfillment,
      items,
      pricingSnapshot: OrderPricingBreakdown.create({
        pricingQuoteId: record.pricingQuoteId,
        isPolicyConfigured: record.isPolicyConfigured,
        currency,
        itemsSubtotalInToman: toSafeNumberFromBigInt(
          record.itemsSubtotalInToman,
          'itemsSubtotalInToman',
        ),
        lineDiscountsTotalInToman: toSafeNumberFromBigInt(
          record.lineDiscountsTotalInToman,
          'lineDiscountsTotalInToman',
        ),
        orderDiscountsTotalInToman: toSafeNumberFromBigInt(
          record.orderDiscountsTotalInToman,
          'orderDiscountsTotalInToman',
        ),
        discountsTotalInToman: toSafeNumberFromBigInt(
          record.discountsTotalInToman,
          'discountsTotalInToman',
        ),
        discountedItemsSubtotalInToman: toSafeNumberFromBigInt(
          record.discountedItemsSubtotalInToman,
          'discountedItemsSubtotalInToman',
        ),
        chargesTotalInToman: toSafeNumberFromBigInt(
          record.chargesTotalInToman,
          'chargesTotalInToman',
        ),
        taxRateBps: record.taxRateBps,
        taxCalculationBasis: record.taxCalculationBasis,
        roundingMode: record.roundingMode,
        taxableAmountInToman: toSafeNumberFromBigInt(
          record.taxableAmountInToman,
          'taxableAmountInToman',
        ),
        taxAmountInToman: toSafeNumberFromBigInt(
          record.taxAmountInToman,
          'taxAmountInToman',
        ),
        finalTotalInToman: toSafeNumberFromBigInt(
          record.finalTotalInToman,
          'finalTotalInToman',
        ),
        appliedCharges,
        appliedPromotions,
      }),
      promotionReservationKey: record.promotionReservationKey,
      promotionReservationStatus: record.promotionReservationStatus,
      idempotencyKey: record.idempotencyKey,
      requestFingerprint: record.requestFingerprint,
      cancellation,
      statusHistory,
      placedAt: record.placedAt,
      confirmedAt: record.confirmedAt,
      preparingStartedAt: record.preparingStartedAt,
      readyAt: record.readyAt,
      completedAt: record.completedAt,
      cancelledAt: record.cancelledAt,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      version: record.version,
    });
  }

  static toSummaryReadModel(
    record: PrismaOrderSummaryRow,
  ): OrderSummaryReadModel {
    return {
      id: record.id,
      orderNumber: record.orderNumber,
      organizationId: record.organizationId,
      branchId: record.branchId,
      branchNameFa: record.branchNameFa,
      branchNameEn: record.branchNameEn,
      customerId: record.customerId,
      status: record.status,
      paymentStatus: record.paymentStatus,
      paidAt: record.paidAt,
      fulfillmentType: record.fulfillmentType,
      itemsCount: record.itemsCount,
      totalQuantity: record.totalQuantity,
      finalTotalInToman: toSafeNumberFromBigInt(
        record.finalTotalInToman,
        'finalTotalInToman',
      ),
      currency: record.currency,
      placedAt: new Date(record.placedAt.getTime()),
      updatedAt: new Date(record.updatedAt.getTime()),
      version: record.version,
    };
  }
}
