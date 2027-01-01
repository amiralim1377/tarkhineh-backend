import type { TransactionContext } from '../../../../shared/application/ports/transaction-runner.port.js';
import type { OrderPaymentSnapshot } from '../../../order/contracts/order-payment.contract.js';
import type { PaymentDomainEvent } from '../../domain/events/payment-domain-events.js';
import type {
  GatewayHealthStatus,
  MerchantAccountEnvironment,
  PaymentActorType,
  PaymentCallbackInboxStatus,
  PaymentCurrency,
  PaymentSettlementRecoveryStatus,
} from '../../domain/types/payment.types.js';
import type { PaymentInitiationOperation } from '../../domain/entities/payment-initiation-operation.entity.js';

export const GATEWAY_HEALTH_REPOSITORY_PORT = Symbol(
  'GATEWAY_HEALTH_REPOSITORY_PORT',
);
export const PAYMENT_CALLBACK_INBOX_REPOSITORY_PORT = Symbol(
  'PAYMENT_CALLBACK_INBOX_REPOSITORY_PORT',
);
export const PAYMENT_OUTBOX_REPOSITORY_PORT = Symbol(
  'PAYMENT_OUTBOX_REPOSITORY_PORT',
);
export const PAYMENT_INITIATION_OPERATION_REPOSITORY_PORT = Symbol(
  'PAYMENT_INITIATION_OPERATION_REPOSITORY_PORT',
);
export const PAYMENT_SETTLEMENT_RECOVERY_REPOSITORY_PORT = Symbol(
  'PAYMENT_SETTLEMENT_RECOVERY_REPOSITORY_PORT',
);
export const PAYMENT_CONFIG_PORT = Symbol('PAYMENT_CONFIG_PORT');
export const PAYMENT_AUTHORIZATION_PORT = Symbol('PAYMENT_AUTHORIZATION_PORT');
export const PAYMENT_ORGANIZATION_BRANCH_PORT = Symbol(
  'PAYMENT_ORGANIZATION_BRANCH_PORT',
);
export const PAYMENT_ORDER_PORT = Symbol('PAYMENT_ORDER_PORT');

export interface GatewayHealthRecord {
  readonly merchantAccountId: string;
  readonly status: GatewayHealthStatus;
  readonly consecutiveFailures: number;
  readonly consecutiveSuccesses: number;
  readonly lastFailureAt: Date | null;
  readonly lastSuccessAt: Date | null;
  readonly lastFailureCode: string | null;
  readonly circuitOpenUntil: Date | null;
}

export interface GatewayHealthRepository {
  findByMerchantAccountIds(
    merchantAccountIds: readonly string[],
  ): Promise<ReadonlyMap<string, GatewayHealthRecord>>;

  recordOutcome(input: {
    readonly merchantAccountId: string;
    readonly outcome: 'SUCCESS' | 'DEFINITIVE_FAILURE' | 'AMBIGUOUS_FAILURE';
    readonly failureCode?: string | null;
    readonly degradedThreshold: number;
    readonly unhealthyThreshold: number;
    readonly circuitOpenDurationSeconds: number;
    readonly now: Date;
  }): Promise<void>;
}

export class DuplicateInitiationOperationError extends Error {
  constructor(
    readonly organizationId: string,
    readonly idempotencyKey: string,
  ) {
    super(
      `Initiation operation with idempotency key "${idempotencyKey}" already exists in organization "${organizationId}".`,
    );
    this.name = DuplicateInitiationOperationError.name;
  }
}

export class InitiationOperationConcurrencyConflictError extends Error {
  constructor(readonly initiationId: string) {
    super(
      `PaymentInitiationOperation "${initiationId}" was modified concurrently.`,
    );
    this.name = InitiationOperationConcurrencyConflictError.name;
  }
}

export interface PaymentInitiationOperationRepository {
  findByIdempotencyKey(
    organizationId: string,
    idempotencyKey: string,
    transactionContext?: TransactionContext,
  ): Promise<PaymentInitiationOperation | null>;

  findByIdempotencyKeyForUpdate(
    organizationId: string,
    idempotencyKey: string,
    transactionContext: TransactionContext,
  ): Promise<PaymentInitiationOperation | null>;

  findByIdForUpdate(
    id: string,
    transactionContext: TransactionContext,
  ): Promise<PaymentInitiationOperation | null>;

  findByAttemptId(
    attemptId: string,
    transactionContext?: TransactionContext,
  ): Promise<PaymentInitiationOperation | null>;

  findStaleInProgressIds(
    staleBefore: Date,
    limit: number,
  ): Promise<readonly string[]>;

  pruneExpiredUnreferenced(
    expiredBefore: Date,
    limit: number,
  ): Promise<number>;

  save(
    operation: PaymentInitiationOperation,
    transactionContext?: TransactionContext,
  ): Promise<void>;

  update(
    operation: PaymentInitiationOperation,
    expectedVersion: number,
    transactionContext?: TransactionContext,
  ): Promise<void>;
}

export interface PaymentSettlementRecoveryRecord {
  readonly id: string;
  readonly paymentId: string;
  readonly attemptId: string;
  readonly orderId: string;
  readonly provider: string;
  readonly merchantAccountId: string;
  readonly providerTransactionId: string;
  readonly providerReference: string | null;
  readonly verifiedAmountInToman: number;
  readonly verifiedCurrency: PaymentCurrency;
  readonly verifiedAt: Date;
  readonly actorType: PaymentActorType;
  readonly actorUserId: string | null;
  readonly status: PaymentSettlementRecoveryStatus;
  readonly attempts: number;
  readonly nextRetryAt: Date;
  readonly failureCode: string | null;
  readonly failureMessage: string | null;
  readonly appliedAt: Date | null;
}

export interface PaymentSettlementRecoveryRepository {
  recordPending(
    input: {
      readonly paymentId: string;
      readonly attemptId: string;
      readonly orderId: string;
      readonly provider: string;
      readonly merchantAccountId: string;
      readonly providerTransactionId: string;
      readonly providerReference: string | null;
      readonly verifiedAmountInToman: number;
      readonly verifiedCurrency: PaymentCurrency;
      readonly verifiedAt: Date;
      readonly actorType: PaymentActorType;
      readonly actorUserId: string | null;
      readonly failureCode?: string | null;
      readonly failureMessage?: string | null;
      readonly nextRetryAt: Date;
      readonly now: Date;
    },
    transactionContext?: TransactionContext,
  ): Promise<void>;

  findDuePending(
    now: Date,
    limit: number,
  ): Promise<readonly PaymentSettlementRecoveryRecord[]>;

  findByAttemptId(
    attemptId: string,
    transactionContext?: TransactionContext,
  ): Promise<PaymentSettlementRecoveryRecord | null>;

  findUnresolvedByPaymentId(
    paymentId: string,
    transactionContext?: TransactionContext,
  ): Promise<PaymentSettlementRecoveryRecord | null>;

  markApplied(
    attemptId: string,
    appliedAt: Date,
    transactionContext?: TransactionContext,
  ): Promise<void>;

  markFailedRetry(input: {
    readonly attemptId: string;
    readonly failureCode: string;
    readonly failureMessage?: string | null;
    readonly nextRetryAt: Date;
    readonly maxAttempts: number;
    readonly now: Date;
  }): Promise<void>;
}

export interface PaymentCallbackInboxRepository {
  tryRecord(input: {
    readonly provider: string;
    readonly merchantAccountId: string;
    readonly paymentAttemptId: string | null;
    readonly deduplicationKey: string;
    readonly eventKind: 'CALLBACK' | 'WEBHOOK';
    readonly sanitizedSummary?: string | null;
    readonly now: Date;
  }): Promise<{
    readonly id: string;
    readonly isDuplicate: boolean;
    readonly status: PaymentCallbackInboxStatus;
  }>;

  markProcessed(
    input: {
      readonly provider: string;
      readonly merchantAccountId: string;
      readonly deduplicationKey: string;
      readonly processedAt: Date;
    },
    transactionContext?: TransactionContext,
  ): Promise<void>;

  markRetryableFailure(
    input: {
      readonly provider: string;
      readonly merchantAccountId: string;
      readonly deduplicationKey: string;
      readonly errorCode: string;
      readonly now: Date;
    },
    transactionContext?: TransactionContext,
  ): Promise<void>;
}

export interface ClaimedOutboxEvent {
  readonly id: string;
  readonly eventType: string;
  readonly schemaVersion: number;
  readonly aggregateType: string;
  readonly aggregateId: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly orderId: string;
  readonly paymentId: string;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly attempts: number;
  readonly occurredAt: Date;
}

export interface PaymentOutboxRepository {
  enqueue(
    events: readonly PaymentDomainEvent[],
    transactionContext: TransactionContext,
  ): Promise<void>;

  claimDueBatch(input: {
    readonly workerId: string;
    readonly leaseDurationMs: number;
    readonly batchSize: number;
    readonly now: Date;
  }): Promise<readonly ClaimedOutboxEvent[]>;

  markLocalLogAcknowledged(
    id: string,
    workerId: string,
    sinkType: string,
    now: Date,
  ): Promise<void>;

  markPublished(
    id: string,
    workerId: string,
    now: Date,
    sinkType?: string,
  ): Promise<void>;

  markFailed(input: {
    readonly id: string;
    readonly workerId: string;
    readonly errorCode: string;
    readonly nextAttemptAt: Date;
    readonly maxAttempts: number;
    readonly now: Date;
  }): Promise<void>;
}

export type PaymentOutboxDeliveryResult =
  | {
      readonly kind: 'LOCAL_LOG_ACKNOWLEDGED';
      readonly sinkType: string;
    }
  | {
      readonly kind: 'PUBLISHED';
      readonly sinkType: string;
    }
  | {
      readonly kind: 'RETRYABLE_FAILURE';
      readonly errorCode: string;
    };

export const PAYMENT_OUTBOX_SINK_PORT = Symbol('PAYMENT_OUTBOX_SINK_PORT');

export interface PaymentOutboxSinkPort {
  deliver(event: ClaimedOutboxEvent): Promise<PaymentOutboxDeliveryResult>;
}

export interface PaymentRuntimeConfig {
  readonly defaultTimeoutSeconds: number;
  readonly staleAttemptGraceSeconds: number;
  readonly initiationLeaseSeconds: number;
  readonly initiationReplayWindowSeconds: number;
  readonly callbackBaseUrl: string | null;
  readonly activeEnvironment: MerchantAccountEnvironment;
  readonly reconciliationIntervalMs: number;
  readonly expirationIntervalMs: number;
  readonly outboxDispatchIntervalMs: number;
  readonly healthDegradedThreshold: number;
  readonly healthUnhealthyThreshold: number;
  readonly healthCircuitOpenDurationSeconds: number;
}

export interface PaymentConfigPort {
  getConfig(): PaymentRuntimeConfig;
  buildCallbackUrl(provider: string, attemptId: string): string;
}

export interface PaymentAuthorizationPort {
  canReadOrganizationPayments(
    actorUserId: string,
    organizationId: string,
  ): Promise<boolean>;

  canManageOrganizationPayments(
    actorUserId: string,
    organizationId: string,
  ): Promise<boolean>;

  canReadBranchPayments(
    actorUserId: string,
    organizationId: string,
    branchId: string,
  ): Promise<boolean>;

  canManageBranchRouting(
    actorUserId: string,
    organizationId: string,
    branchId: string,
  ): Promise<boolean>;

  canRequestRefund(
    actorUserId: string,
    organizationId: string,
    branchId: string,
  ): Promise<boolean>;

  canApproveRefund(
    actorUserId: string,
    organizationId: string,
  ): Promise<boolean>;
}

export interface PaymentOrganizationBranchPort {
  findOrganizationById(
    organizationId: string,
  ): Promise<{ readonly id: string; readonly status: string } | null>;

  findBranchById(branchId: string): Promise<{
    readonly id: string;
    readonly organizationId: string;
    readonly status: string;
  } | null>;

  findBranchesByOrganizationAndIds(
    organizationId: string,
    branchIds: readonly string[],
  ): Promise<
    readonly { readonly id: string; readonly organizationId: string }[]
  >;
}

export interface PaymentOrderPort {
  findOrderPaymentSnapshot(
    orderId: string,
    transactionContext?: TransactionContext,
  ): Promise<OrderPaymentSnapshot | null>;

  findOrderPaymentSnapshotForUpdate(
    orderId: string,
    transactionContext: TransactionContext,
  ): Promise<OrderPaymentSnapshot | null>;

  recordOrderPaid(
    input: {
      readonly orderId: string;
      readonly paymentId: string;
      readonly settledAt: Date;
    },
    transactionContext: TransactionContext,
  ): Promise<void>;

  recordOrderRefundStatus(
    input: {
      readonly orderId: string;
      readonly paymentId: string;
      readonly status: 'PARTIALLY_REFUNDED' | 'REFUNDED';
      readonly updatedAt: Date;
    },
    transactionContext: TransactionContext,
  ): Promise<void>;
}
