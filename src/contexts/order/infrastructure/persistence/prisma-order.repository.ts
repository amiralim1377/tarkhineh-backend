import { Injectable } from '@nestjs/common';

import type { Prisma } from '../../../../generated/prisma/client.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PrismaTransactionContext } from '../../../../prisma/transaction/prisma-transaction-context.js';
import type { TransactionContext } from '../../../../shared/application/ports/transaction-runner.port.js';
import type { OrderRepository } from '../../application/ports/order.repository.port.js';
import {
  DuplicateOrderCartError,
  DuplicateOrderIdempotencyError,
  DuplicateOrderNumberError,
  DuplicateOrderQuoteError,
  OrderConcurrencyConflictError,
} from '../../application/ports/order.repository.port.js';
import type { Order } from '../../domain/entities/order.entity.js';
import {
  ORDER_AGGREGATE_INCLUDE,
  PrismaOrderMapper,
} from './mappers/prisma-order.mapper.js';
import { isOrderUniqueConstraintViolation } from './prisma-order-unique-constraint.util.js';

type OrderDbClient = PrismaService | Prisma.TransactionClient;

@Injectable()
export class PrismaOrderRepository implements OrderRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(
    orderId: string,
    transactionContext?: TransactionContext,
  ): Promise<Order | null> {
    try {
      const client = this.getClient(transactionContext);
      const record = await client.order.findUnique({
        where: { id: orderId },
        include: ORDER_AGGREGATE_INCLUDE,
      });

      return record ? PrismaOrderMapper.toDomain(record) : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findByIdForUpdate(
    orderId: string,
    transactionContext: TransactionContext,
  ): Promise<Order | null> {
    try {
      const tx = this.getClient(transactionContext);
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id"
        FROM "orders"
        WHERE "id" = ${orderId}
        FOR UPDATE
      `;
      if (locked.length === 0) {
        return null;
      }

      const record = await tx.order.findUnique({
        where: { id: orderId },
        include: ORDER_AGGREGATE_INCLUDE,
      });

      return record ? PrismaOrderMapper.toDomain(record) : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findByOrderNumber(
    orderNumber: string,
    transactionContext?: TransactionContext,
  ): Promise<Order | null> {
    try {
      const client = this.getClient(transactionContext);
      const record = await client.order.findUnique({
        where: { orderNumber },
        include: ORDER_AGGREGATE_INCLUDE,
      });

      return record ? PrismaOrderMapper.toDomain(record) : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findByIdempotencyKey(
    customerId: string,
    idempotencyKey: string,
    transactionContext?: TransactionContext,
  ): Promise<Order | null> {
    if (!customerId.trim() || !idempotencyKey.trim()) {
      return null;
    }

    try {
      const client = this.getClient(transactionContext);
      const record = await client.order.findFirst({
        where: { customerId, idempotencyKey },
        include: ORDER_AGGREGATE_INCLUDE,
      });

      return record ? PrismaOrderMapper.toDomain(record) : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findBySourceCartId(
    sourceCartId: string,
    transactionContext?: TransactionContext,
  ): Promise<Order | null> {
    try {
      const client = this.getClient(transactionContext);
      const record = await client.order.findFirst({
        where: { sourceCartId },
        include: ORDER_AGGREGATE_INCLUDE,
      });

      return record ? PrismaOrderMapper.toDomain(record) : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async save(
    order: Order,
    transactionContext?: TransactionContext,
  ): Promise<void> {
    try {
      await this.runInTransaction(transactionContext, async (tx) => {
        const totalQuantity = order.items.reduce(
          (sum, item) => sum + item.quantity.value,
          0,
        );
        const deliveryAddress = order.fulfillment.deliveryAddress;

        await tx.order.create({
          data: {
            id: order.id,
            orderNumber: order.orderNumber.value,
            organizationId: order.organizationId,
            branchId: order.branchId,
            branchNameFa: order.branchSnapshot.nameFa,
            branchNameEn: order.branchSnapshot.nameEn,
            customerId: order.customerId,
            placedByUserId: order.placedByUserId,
            sourceCartId: order.sourceCartId,
            pricingQuoteId: order.pricingSnapshot.pricingQuoteId,
            isPolicyConfigured: order.pricingSnapshot.isPolicyConfigured,
            status: order.status,
            fulfillmentType: order.fulfillment.type,
            contactName: order.fulfillment.contact.name,
            contactPhone: order.fulfillment.contact.phoneNumber,
            deliveryAddressLine: deliveryAddress?.addressLine ?? null,
            deliveryCity: deliveryAddress?.city ?? null,
            deliveryPostalCode: deliveryAddress?.postalCode ?? null,
            deliveryUnit: deliveryAddress?.unit ?? null,
            deliveryNotes: deliveryAddress?.deliveryNotes ?? null,
            tableNumber: order.fulfillment.tableNumber,
            customerNote: order.fulfillment.customerNote,
            currency: order.pricingSnapshot.currency,
            itemsSubtotalInToman: BigInt(
              order.pricingSnapshot.itemsSubtotal.amountInToman,
            ),
            lineDiscountsTotalInToman: BigInt(
              order.pricingSnapshot.lineDiscountsTotal.amountInToman,
            ),
            orderDiscountsTotalInToman: BigInt(
              order.pricingSnapshot.orderDiscountsTotal.amountInToman,
            ),
            discountsTotalInToman: BigInt(
              order.pricingSnapshot.discountsTotal.amountInToman,
            ),
            discountedItemsSubtotalInToman: BigInt(
              order.pricingSnapshot.discountedItemsSubtotal.amountInToman,
            ),
            chargesTotalInToman: BigInt(
              order.pricingSnapshot.chargesTotal.amountInToman,
            ),
            taxRateBps: order.pricingSnapshot.taxRateBps,
            taxCalculationBasis: order.pricingSnapshot.taxCalculationBasis,
            roundingMode: order.pricingSnapshot.roundingMode,
            taxableAmountInToman: BigInt(
              order.pricingSnapshot.taxableAmount.amountInToman,
            ),
            taxAmountInToman: BigInt(
              order.pricingSnapshot.taxAmount.amountInToman,
            ),
            finalTotalInToman: BigInt(
              order.pricingSnapshot.finalTotal.amountInToman,
            ),
            itemsCount: order.items.length,
            totalQuantity,
            promotionReservationKey: order.promotionReservationKey,
            promotionReservationStatus: order.promotionReservationStatus,
            idempotencyKey: order.idempotencyKey,
            requestFingerprint: order.requestFingerprint,
            cancelledByActorType:
              order.cancellation?.cancelledByActorType ?? null,
            cancelledByUserId: order.cancellation?.cancelledByUserId ?? null,
            cancellationCategory:
              order.cancellation?.cancellationCategory ?? null,
            cancellationReason: order.cancellation?.reason ?? null,
            placedAt: order.placedAt,
            confirmedAt: order.confirmedAt,
            preparingStartedAt: order.preparingStartedAt,
            readyAt: order.readyAt,
            completedAt: order.completedAt,
            cancelledAt: order.cancelledAt,
            createdAt: order.createdAt,
            updatedAt: order.updatedAt,
            version: order.version,
          },
        });

        await tx.orderItem.createMany({
          data: order.items.map((item) => ({
            id: item.id,
            orderId: order.id,
            lineOrder: item.lineOrder,
            branchMenuItemId: item.branchMenuItemId,
            menuItemId: item.menuItemId,
            nameFa: item.nameFa,
            nameEn: item.nameEn,
            imageId: item.imageId,
            quantity: item.quantity.value,
            basePriceInToman: BigInt(item.pricing.basePrice.amountInToman),
            branchOverridePriceInToman:
              item.pricing.branchOverridePrice !== null
                ? BigInt(item.pricing.branchOverridePrice.amountInToman)
                : null,
            effectiveUnitPriceInToman: BigInt(
              item.pricing.effectiveUnitPrice.amountInToman,
            ),
            priceSource: item.pricing.priceSource,
            lineTotalInToman: BigInt(item.pricing.lineTotal.amountInToman),
            lineDiscountTotalInToman: BigInt(
              item.pricing.lineDiscountTotal.amountInToman,
            ),
            orderDiscountAllocatedInToman: BigInt(
              item.pricing.orderDiscountAllocated.amountInToman,
            ),
            totalDiscountInToman: BigInt(
              item.pricing.totalDiscount.amountInToman,
            ),
            discountedLineTotalInToman: BigInt(
              item.pricing.discountedLineTotal.amountInToman,
            ),
          })),
        });

        const itemIdByOfferingId = new Map(
          order.items.map((item) => [item.branchMenuItemId, item.id]),
        );

        if (order.pricingSnapshot.appliedCharges.length > 0) {
          await tx.orderAppliedCharge.createMany({
            data: order.pricingSnapshot.appliedCharges.map((charge, index) => ({
              orderId: order.id,
              sortOrder: index,
              code: charge.code,
              type: charge.type,
              label: charge.label,
              amountInToman: BigInt(charge.amount.amountInToman),
              taxable: charge.taxable,
            })),
          });
        }

        for (
          let index = 0;
          index < order.pricingSnapshot.appliedPromotions.length;
          index += 1
        ) {
          const promo = order.pricingSnapshot.appliedPromotions[index]!;
          await tx.orderAppliedPromotion.create({
            data: {
              orderId: order.id,
              sortOrder: index,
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
              fixedAmountInToman:
                promo.fixedAmountInToman !== null
                  ? BigInt(promo.fixedAmountInToman)
                  : null,
              applicationBasis: promo.applicationBasis,
              maxDiscountAmountInToman:
                promo.maxDiscountAmountInToman !== null
                  ? BigInt(promo.maxDiscountAmountInToman)
                  : null,
              priority: promo.priority,
              stackingMode: promo.stackingMode,
              exclusivityGroup: promo.exclusivityGroup,
              discountAmountInToman: BigInt(promo.discountAmount.amountInToman),
              lineAllocations:
                promo.lineAllocations.length > 0
                  ? {
                      create: promo.lineAllocations.map((allocation) => ({
                        orderItemId: itemIdByOfferingId.get(
                          allocation.branchMenuItemId,
                        )!,
                        branchMenuItemId: allocation.branchMenuItemId,
                        allocatedDiscountInToman: BigInt(
                          allocation.allocatedDiscount.amountInToman,
                        ),
                      })),
                    }
                  : undefined,
            },
          });
        }

        await tx.orderStatusHistory.createMany({
          data: order.statusHistory.map((entry, sequence) => ({
            orderId: order.id,
            sequence,
            fromStatus: entry.fromStatus,
            toStatus: entry.toStatus,
            changedByActorType: entry.changedByActorType,
            changedByUserId: entry.changedByUserId,
            reason: entry.reason,
            occurredAt: entry.occurredAt,
          })),
        });
      });
    } catch (error) {
      if (
        order.idempotencyKey !== null &&
        isOrderUniqueConstraintViolation(
          error,
          'orders_customer_idempotency_key',
          ['customerId', 'idempotencyKey'],
        )
      ) {
        throw new DuplicateOrderIdempotencyError(
          order.customerId,
          order.idempotencyKey,
        );
      }

      if (
        order.sourceCartId !== null &&
        isOrderUniqueConstraintViolation(error, 'orders_sourceCartId_key', [
          'sourceCartId',
        ])
      ) {
        throw new DuplicateOrderCartError(order.sourceCartId);
      }

      if (
        isOrderUniqueConstraintViolation(error, 'orders_pricingQuoteId_key', [
          'pricingQuoteId',
        ])
      ) {
        throw new DuplicateOrderQuoteError(
          order.pricingSnapshot.pricingQuoteId,
        );
      }

      if (
        isOrderUniqueConstraintViolation(error, 'orders_orderNumber_key', [
          'orderNumber',
        ])
      ) {
        throw new DuplicateOrderNumberError(order.orderNumber.value);
      }

      throw normalizePrismaError(error);
    }
  }

  async update(
    order: Order,
    expectedVersion: number,
    transactionContext?: TransactionContext,
  ): Promise<void> {
    try {
      await this.runInTransaction(transactionContext, async (tx) => {
        const updated = await tx.order.updateMany({
          where: {
            id: order.id,
            version: expectedVersion,
          },
          data: {
            status: order.status,
            promotionReservationStatus: order.promotionReservationStatus,
            cancelledByActorType:
              order.cancellation?.cancelledByActorType ?? null,
            cancelledByUserId: order.cancellation?.cancelledByUserId ?? null,
            cancellationCategory:
              order.cancellation?.cancellationCategory ?? null,
            cancellationReason: order.cancellation?.reason ?? null,
            confirmedAt: order.confirmedAt,
            preparingStartedAt: order.preparingStartedAt,
            readyAt: order.readyAt,
            completedAt: order.completedAt,
            cancelledAt: order.cancelledAt,
            updatedAt: order.updatedAt,
            version: expectedVersion + 1,
          },
        });

        if (updated.count === 0) {
          throw new OrderConcurrencyConflictError(order.id, expectedVersion);
        }

        const existingHistoryCount = await tx.orderStatusHistory.count({
          where: { orderId: order.id },
        });
        const newEntries = order.statusHistory.slice(existingHistoryCount);

        if (newEntries.length > 0) {
          await tx.orderStatusHistory.createMany({
            data: newEntries.map((entry, offset) => ({
              orderId: order.id,
              sequence: existingHistoryCount + offset,
              fromStatus: entry.fromStatus,
              toStatus: entry.toStatus,
              changedByActorType: entry.changedByActorType,
              changedByUserId: entry.changedByUserId,
              reason: entry.reason,
              occurredAt: entry.occurredAt,
            })),
          });
        }
      });
    } catch (error) {
      if (error instanceof OrderConcurrencyConflictError) {
        throw error;
      }
      throw normalizePrismaError(error);
    }
  }

  private getClient(transactionContext?: TransactionContext): OrderDbClient {
    if (!transactionContext) {
      return this.prisma;
    }

    if (!(transactionContext instanceof PrismaTransactionContext)) {
      throw new TypeError(
        'PrismaOrderRepository requires a PrismaTransactionContext.',
      );
    }

    return transactionContext.getClient();
  }

  private async runInTransaction<T>(
    transactionContext: TransactionContext | undefined,
    operation: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    if (transactionContext) {
      if (!(transactionContext instanceof PrismaTransactionContext)) {
        throw new TypeError(
          'PrismaOrderRepository requires a PrismaTransactionContext.',
        );
      }

      return operation(transactionContext.getClient());
    }

    return this.prisma.$transaction(operation);
  }
}
