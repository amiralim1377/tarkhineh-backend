import type { TransactionContext } from '../../../shared/application/ports/transaction-runner.port.js';
import type { OrderCancellationCategory } from '../../order/domain/types/order-cancellation-category.type.js';
import type { OrderLifecycleActorType } from '../../order/domain/types/order-lifecycle-actor-type.type.js';

export const PAYMENT_BRANCH_REJECTION_CONTRACT = Symbol(
  'PAYMENT_BRANCH_REJECTION_CONTRACT',
);

export interface CreateBranchRejectionRefundInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly orderId: string;
  readonly rejectedByUserId: string;
  readonly reason: string;
  readonly occurredAt: Date;
}

export interface CreateBranchRejectionRefundResult {
  readonly refundId: string;
  readonly created: boolean;
  readonly status: string;
  readonly amountInToman: number;
}

export interface HandleCancelledOrderPaymentInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly orderId: string;
  readonly isPaid: boolean;
  readonly cancelledByActorType: OrderLifecycleActorType;
  readonly cancelledByUserId: string | null;
  readonly cancellationCategory: OrderCancellationCategory;
  readonly reason: string;
  readonly occurredAt: Date;
}

export interface HandleCancelledOrderPaymentResult {
  readonly paymentCancelled: boolean;
  readonly refundResult: CreateBranchRejectionRefundResult | null;
}

/**
 * Cross-context contract exported by PaymentModule and called by Order when
 * cancelling/rejecting an Order inside Order's transaction (after `orders` FOR UPDATE
 * is held, preserving canonical `orders -> payments -> ...` lock order).
 *
 * - If paid and cancellation policy warrants a refund: creates one idempotent REQUESTED Refund (ADR-025 / OPEN-05 / OPEN-16).
 * - If unpaid and an idle PENDING Payment exists with no in-flight or UNKNOWN attempt: cancels that idle Payment.
 */
export interface PaymentBranchRejectionContract {
  createRefundRequestForBranchRejection(
    input: CreateBranchRejectionRefundInput,
    transactionContext: TransactionContext,
  ): Promise<CreateBranchRejectionRefundResult | null>;

  onOrderCancelled(
    input: HandleCancelledOrderPaymentInput,
    transactionContext: TransactionContext,
  ): Promise<HandleCancelledOrderPaymentResult>;
}
