import type { TransactionContext } from '../../../shared/application/ports/transaction-runner.port.js';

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

/**
 * Cross-context contract exported by PaymentModule and called by Order when a
 * Branch rejects/cancels an already-paid Order (ADR-025).
 *
 * Runs idempotently inside the caller's TransactionContext so the Order
 * cancellation and the single REQUESTED Refund are committed atomically.
 * Zero money movement occurs until an authorized Organization manager approves.
 */
export interface PaymentBranchRejectionContract {
  createRefundRequestForBranchRejection(
    input: CreateBranchRejectionRefundInput,
    transactionContext: TransactionContext,
  ): Promise<CreateBranchRejectionRefundResult | null>;
}
