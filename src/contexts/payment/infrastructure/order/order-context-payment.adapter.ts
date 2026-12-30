import { Inject, Injectable } from '@nestjs/common';

import type { TransactionContext } from '../../../../shared/application/ports/transaction-runner.port.js';
import {
  ORDER_PAYMENT_CONTRACT,
  type OrderPaymentContract,
  type OrderPaymentSnapshot,
} from '../../../order/contracts/order-payment.contract.js';
import type { PaymentOrderPort } from '../../application/ports/payment-supporting.ports.js';

@Injectable()
export class OrderContextPaymentAdapter implements PaymentOrderPort {
  constructor(
    @Inject(ORDER_PAYMENT_CONTRACT)
    private readonly orderPaymentContract: OrderPaymentContract,
  ) {}

  findOrderPaymentSnapshot(
    orderId: string,
    transactionContext?: TransactionContext,
  ): Promise<OrderPaymentSnapshot | null> {
    return this.orderPaymentContract.findOrderPaymentSnapshot(
      orderId,
      transactionContext,
    );
  }

  findOrderPaymentSnapshotForUpdate(
    orderId: string,
    transactionContext: TransactionContext,
  ): Promise<OrderPaymentSnapshot | null> {
    return this.orderPaymentContract.findOrderPaymentSnapshotForUpdate(
      orderId,
      transactionContext,
    );
  }

  recordOrderPaid(
    input: {
      readonly orderId: string;
      readonly paymentId: string;
      readonly settledAt: Date;
    },
    transactionContext: TransactionContext,
  ): Promise<void> {
    return this.orderPaymentContract.recordOrderPaid(input, transactionContext);
  }

  recordOrderRefundStatus(
    input: {
      readonly orderId: string;
      readonly paymentId: string;
      readonly status: 'PARTIALLY_REFUNDED' | 'REFUNDED';
      readonly updatedAt: Date;
    },
    transactionContext: TransactionContext,
  ): Promise<void> {
    return this.orderPaymentContract.recordOrderRefundStatus(
      input,
      transactionContext,
    );
  }
}
