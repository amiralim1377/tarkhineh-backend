import type { TransactionContext } from '../../../shared/application/ports/transaction-runner.port.js';
import type { OrderPaymentStatus } from '../domain/types/order-payment-status.type.js';
import type { OrderStatus } from '../domain/types/order-status.type.js';

export const ORDER_PAYMENT_CONTRACT = Symbol('ORDER_PAYMENT_CONTRACT');

export interface OrderPaymentSnapshot {
  readonly orderId: string;
  readonly orderNumber: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly customerId: string;
  readonly pricingQuoteId: string;
  readonly orderStatus: OrderStatus;
  readonly paymentStatus: OrderPaymentStatus;
  readonly orderPayableAmountInToman: number;
  /**
   * OPEN-12: Customer-borne gateway fee formula/legality is unresolved and
   * Pricing Quote does not yet expose a gateway fee. Kept explicit as 0.
   */
  readonly gatewayFeeAmountInToman: number;
  readonly payableAmountInToman: number;
  readonly currency: 'TOMAN';
  readonly paymentEligible: boolean;
  readonly orderVersion: number;
}

export interface RecordOrderPaidInput {
  readonly orderId: string;
  readonly paymentId: string;
  readonly settledAt: Date;
}

export interface RecordOrderRefundStatusInput {
  readonly orderId: string;
  readonly paymentId: string;
  readonly status: 'PARTIALLY_REFUNDED' | 'REFUNDED';
  readonly updatedAt: Date;
}

/**
 * Cross-context contract owned and exported by OrderPaymentContractModule.
 *
 * Payment uses this contract to read authoritative payable amount/scope and
 * notify Order of verified payment/refund outcomes inside the shared DB
 * transaction without accessing Order persistence or transitioning Order.status.
 */
export interface OrderPaymentContract {
  findOrderPaymentSnapshot(
    orderId: string,
    transactionContext?: TransactionContext,
  ): Promise<OrderPaymentSnapshot | null>;

  recordOrderPaid(
    input: RecordOrderPaidInput,
    transactionContext: TransactionContext,
  ): Promise<void>;

  recordOrderRefundStatus(
    input: RecordOrderRefundStatusInput,
    transactionContext: TransactionContext,
  ): Promise<void>;
}
