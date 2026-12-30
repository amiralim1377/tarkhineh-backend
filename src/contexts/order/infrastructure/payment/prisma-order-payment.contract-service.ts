import { Injectable } from '@nestjs/common';

import type { Prisma } from '../../../../generated/prisma/client.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PrismaTransactionContext } from '../../../../prisma/transaction/prisma-transaction-context.js';
import type { TransactionContext } from '../../../../shared/application/ports/transaction-runner.port.js';
import type {
  OrderPaymentContract,
  OrderPaymentSnapshot,
  RecordOrderPaidInput,
  RecordOrderRefundStatusInput,
} from '../../contracts/order-payment.contract.js';
import { ORDER_PAYMENT_STATUS } from '../../domain/types/order-payment-status.type.js';
import { ORDER_STATUS } from '../../domain/types/order-status.type.js';
import { OrderMoney } from '../../domain/value-objects/order-money.vo.js';

type OrderDbClient = PrismaService | Prisma.TransactionClient;

@Injectable()
export class PrismaOrderPaymentContractService implements OrderPaymentContract {
  constructor(private readonly prisma: PrismaService) {}

  async findOrderPaymentSnapshot(
    orderId: string,
    transactionContext?: TransactionContext,
  ): Promise<OrderPaymentSnapshot | null> {
    try {
      const client = this.getClient(transactionContext);
      return await this.loadSnapshot(orderId, client);
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findOrderPaymentSnapshotForUpdate(
    orderId: string,
    transactionContext: TransactionContext,
  ): Promise<OrderPaymentSnapshot | null> {
    try {
      const tx = this.requireTxClient(transactionContext);
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id"
        FROM "orders"
        WHERE "id" = ${orderId}
        FOR UPDATE
      `;
      if (locked.length === 0) {
        return null;
      }
      return await this.loadSnapshot(orderId, tx);
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  private async loadSnapshot(
    orderId: string,
    client: OrderDbClient,
  ): Promise<OrderPaymentSnapshot | null> {
    const record = await client.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        orderNumber: true,
        organizationId: true,
        branchId: true,
        customerId: true,
        pricingQuoteId: true,
        status: true,
        paymentStatus: true,
        cancelledByActorType: true,
        cancellationCategory: true,
        cancellationReason: true,
        cancelledAt: true,
        currency: true,
        finalTotalInToman: true,
        version: true,
      },
    });

    if (!record) {
      return null;
    }

    const orderPayable = OrderMoney.fromBigIntToman(
      record.finalTotalInToman,
      'finalTotalInToman',
      record.currency,
    ).amountInToman;

    // OPEN-12: Gateway fee formula/legality unresolved; keep explicit as 0.
    const gatewayFeeAmountInToman = 0;

    return {
      orderId: record.id,
      orderNumber: record.orderNumber,
      organizationId: record.organizationId,
      branchId: record.branchId,
      customerId: record.customerId,
      pricingQuoteId: record.pricingQuoteId,
      orderStatus: record.status,
      paymentStatus: record.paymentStatus,
      cancelledByActorType: record.cancelledByActorType,
      cancellationCategory:
        record.cancellationCategory ??
        (record.status === ORDER_STATUS.CANCELLED
          ? 'LEGACY_UNCLASSIFIED'
          : null),
      cancellationReason: record.cancellationReason,
      cancelledAt: record.cancelledAt,
      orderPayableAmountInToman: orderPayable,
      gatewayFeeAmountInToman,
      payableAmountInToman: orderPayable + gatewayFeeAmountInToman,
      currency: 'TOMAN',
      paymentEligible:
        record.status === ORDER_STATUS.PENDING &&
        record.paymentStatus === ORDER_PAYMENT_STATUS.UNPAID &&
        orderPayable > 0,
      orderVersion: record.version,
    };
  }

  async recordOrderPaid(
    input: RecordOrderPaidInput,
    transactionContext: TransactionContext,
  ): Promise<void> {
    try {
      const tx = this.requireTxClient(transactionContext);
      // Idempotent & monotonic: never regress PARTIALLY_REFUNDED / REFUNDED back to PAID.
      await tx.order.updateMany({
        where: {
          id: input.orderId,
          paymentStatus: ORDER_PAYMENT_STATUS.UNPAID,
        },
        data: {
          paymentStatus: ORDER_PAYMENT_STATUS.PAID,
          paidAt: input.settledAt,
          updatedAt: input.settledAt,
          version: { increment: 1 },
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async recordOrderRefundStatus(
    input: RecordOrderRefundStatusInput,
    transactionContext: TransactionContext,
  ): Promise<void> {
    try {
      const tx = this.requireTxClient(transactionContext);
      const allowedPrevious =
        input.status === ORDER_PAYMENT_STATUS.REFUNDED
          ? [ORDER_PAYMENT_STATUS.PAID, ORDER_PAYMENT_STATUS.PARTIALLY_REFUNDED]
          : [ORDER_PAYMENT_STATUS.PAID];

      await tx.order.updateMany({
        where: {
          id: input.orderId,
          paymentStatus: { in: allowedPrevious },
        },
        data: {
          paymentStatus: input.status,
          updatedAt: input.updatedAt,
          version: { increment: 1 },
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  private getClient(transactionContext?: TransactionContext): OrderDbClient {
    if (!transactionContext) {
      return this.prisma;
    }
    return this.requireTxClient(transactionContext);
  }

  private requireTxClient(
    transactionContext: TransactionContext,
  ): Prisma.TransactionClient {
    if (!(transactionContext instanceof PrismaTransactionContext)) {
      throw new TypeError(
        'PrismaOrderPaymentContractService requires a PrismaTransactionContext.',
      );
    }
    return transactionContext.getClient();
  }
}
