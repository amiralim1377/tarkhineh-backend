import type { TransactionContext } from '../../../../shared/application/ports/transaction-runner.port.js';
import type { Payment } from '../../domain/entities/payment.entity.js';
import type { PaymentStatus } from '../../domain/types/payment.types.js';

export const PAYMENT_REPOSITORY_PORT = Symbol('PAYMENT_REPOSITORY_PORT');

export class DuplicatePaymentIdempotencyError extends Error {
  constructor(
    readonly organizationId: string,
    readonly idempotencyKey: string,
  ) {
    super(
      `Duplicate payment idempotency key "${idempotencyKey}" in organization "${organizationId}".`,
    );
    this.name = DuplicatePaymentIdempotencyError.name;
  }
}

export class DuplicateActivePaymentOrderError extends Error {
  constructor(readonly orderId: string) {
    super(
      `An active or settled payment already exists for order "${orderId}".`,
    );
    this.name = DuplicateActivePaymentOrderError.name;
  }
}

export class DuplicateActivePaymentAttemptError extends Error {
  constructor(readonly paymentId: string) {
    super(`Payment "${paymentId}" already has an active or unknown attempt.`);
    this.name = DuplicateActivePaymentAttemptError.name;
  }
}

export class DuplicateSucceededPaymentAttemptError extends Error {
  constructor(readonly paymentId: string) {
    super(`Payment "${paymentId}" already has a succeeded attempt.`);
    this.name = DuplicateSucceededPaymentAttemptError.name;
  }
}

export class DuplicateProviderTransactionError extends Error {
  constructor(
    readonly provider: string,
    readonly merchantAccountId: string,
    readonly providerTransactionId: string,
  ) {
    super(
      `Provider transaction "${providerTransactionId}" already exists for ${provider}/${merchantAccountId}.`,
    );
    this.name = DuplicateProviderTransactionError.name;
  }
}

export class PaymentConcurrencyConflictError extends Error {
  constructor(
    readonly paymentId: string,
    readonly expectedVersion: number,
  ) {
    super(
      `Payment "${paymentId}" was modified concurrently (expected version ${expectedVersion}).`,
    );
    this.name = PaymentConcurrencyConflictError.name;
  }
}

export interface ListPaymentsPageInput {
  readonly organizationId: string;
  readonly branchId?: string;
  readonly status?: PaymentStatus;
  readonly orderId?: string;
  readonly offset: number;
  readonly limit: number;
}

export interface PaymentRepository {
  findById(
    paymentId: string,
    transactionContext?: TransactionContext,
  ): Promise<Payment | null>;

  findByIdForUpdate(
    paymentId: string,
    transactionContext: TransactionContext,
  ): Promise<Payment | null>;

  findByOrderId(
    orderId: string,
    transactionContext?: TransactionContext,
  ): Promise<Payment | null>;

  findByOrderIdForUpdate(
    orderId: string,
    transactionContext: TransactionContext,
  ): Promise<Payment | null>;

  findActiveByOrderId(
    orderId: string,
    transactionContext?: TransactionContext,
  ): Promise<Payment | null>;

  findLatestSettledByOrderIdForUpdate(
    orderId: string,
    transactionContext: TransactionContext,
  ): Promise<Payment | null>;

  findByAttemptId(
    attemptId: string,
    transactionContext?: TransactionContext,
  ): Promise<Payment | null>;

  findByIdForAttemptUpdate(
    attemptId: string,
    transactionContext: TransactionContext,
  ): Promise<Payment | null>;

  findByProviderTransaction(
    provider: string,
    merchantAccountId: string,
    providerTransactionId: string,
    transactionContext?: TransactionContext,
  ): Promise<Payment | null>;

  findByIdempotencyKey(
    organizationId: string,
    idempotencyKey: string,
    transactionContext?: TransactionContext,
  ): Promise<Payment | null>;

  findUnknownAttemptCandidates(
    now: Date,
    limit: number,
  ): Promise<
    readonly { readonly paymentId: string; readonly attemptId: string }[]
  >;

  findStaleInFlightAttemptCandidates(
    staleBefore: Date,
    limit: number,
    awaitingCustomerExpiresBefore?: Date,
  ): Promise<
    readonly { readonly paymentId: string; readonly attemptId: string }[]
  >;

  findExpiredPendingPaymentIds(
    now: Date,
    limit: number,
  ): Promise<readonly string[]>;

  listPage(input: ListPaymentsPageInput): Promise<{
    readonly items: readonly Payment[];
    readonly totalItems: number;
  }>;

  save(
    payment: Payment,
    transactionContext?: TransactionContext,
  ): Promise<void>;

  update(
    payment: Payment,
    expectedVersion: number,
    transactionContext?: TransactionContext,
  ): Promise<void>;
}
