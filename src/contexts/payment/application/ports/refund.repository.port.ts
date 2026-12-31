import type { TransactionContext } from '../../../../shared/application/ports/transaction-runner.port.js';
import type { Refund } from '../../domain/entities/refund.entity.js';
import type {
  RefundSourceType,
  RefundStatus,
} from '../../domain/types/payment.types.js';

export const REFUND_REPOSITORY_PORT = Symbol('REFUND_REPOSITORY_PORT');

export class DuplicateRefundIdempotencyError extends Error {
  constructor(
    readonly organizationId: string,
    readonly idempotencyKey: string,
  ) {
    super(
      `Duplicate refund idempotency key "${idempotencyKey}" in organization "${organizationId}".`,
    );
    this.name = DuplicateRefundIdempotencyError.name;
  }
}

export class DuplicateRefundSourceError extends Error {
  constructor(
    readonly paymentId: string,
    readonly sourceType: RefundSourceType,
    readonly sourceReferenceId: string,
  ) {
    super(
      `Refund already exists for payment "${paymentId}", source "${sourceType}:${sourceReferenceId}".`,
    );
    this.name = DuplicateRefundSourceError.name;
  }
}

export class DuplicateProviderRefundRefError extends Error {
  constructor(
    readonly provider: string,
    readonly merchantAccountId: string,
    readonly providerRefundReference: string,
  ) {
    super(
      `Provider refund reference "${providerRefundReference}" already exists for ${provider}/${merchantAccountId}.`,
    );
    this.name = DuplicateProviderRefundRefError.name;
  }
}

export class RefundConcurrencyConflictError extends Error {
  constructor(
    readonly refundId: string,
    readonly expectedVersion: number,
  ) {
    super(
      `Refund "${refundId}" was modified concurrently (expected version ${expectedVersion}).`,
    );
    this.name = RefundConcurrencyConflictError.name;
  }
}

export interface ListRefundsPageInput {
  readonly organizationId: string;
  readonly branchId?: string;
  readonly paymentId?: string;
  readonly orderId?: string;
  readonly status?: RefundStatus;
  readonly offset: number;
  readonly limit: number;
}

export interface RefundRepository {
  findById(
    refundId: string,
    transactionContext?: TransactionContext,
  ): Promise<Refund | null>;

  findByIdForUpdate(
    refundId: string,
    transactionContext: TransactionContext,
  ): Promise<Refund | null>;

  findByIdempotencyKey(
    organizationId: string,
    idempotencyKey: string,
    transactionContext?: TransactionContext,
  ): Promise<Refund | null>;

  findBySource(
    paymentId: string,
    sourceType: RefundSourceType,
    sourceReferenceId: string,
    transactionContext?: TransactionContext,
  ): Promise<Refund | null>;

  findByPaymentId(
    paymentId: string,
    transactionContext?: TransactionContext,
  ): Promise<readonly Refund[]>;

  /** Bucket 1: Sums capacity-reserving non-excess refunds for the Payment. */
  sumCapacityReservingAmountForPayment(
    paymentId: string,
    transactionContext: TransactionContext,
    excludeRefundId?: string,
  ): Promise<bigint>;

  /** Bucket 2: Sums capacity-reserving EXCESS_PAYMENT refunds for a specific Attempt. */
  sumCapacityReservingAmountForAttempt(
    paymentAttemptId: string,
    transactionContext: TransactionContext,
    excludeRefundId?: string,
  ): Promise<bigint>;

  findStaleProcessingRefundIds(
    now: Date,
    staleBefore: Date,
    limit: number,
  ): Promise<readonly string[]>;

  findUnknownRefundIdsDueForReconciliation(
    now: Date,
    limit: number,
  ): Promise<readonly string[]>;

  listPage(input: ListRefundsPageInput): Promise<{
    readonly items: readonly Refund[];
    readonly totalItems: number;
  }>;

  save(refund: Refund, transactionContext?: TransactionContext): Promise<void>;

  update(
    refund: Refund,
    expectedVersion: number,
    transactionContext?: TransactionContext,
  ): Promise<void>;
}
