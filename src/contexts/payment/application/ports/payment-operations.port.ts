import type { PaymentSettlementRecoveryRecord } from './payment-supporting.ports.js';

export const PAYMENT_OPERATIONS_PORT = Symbol('PAYMENT_OPERATIONS_PORT');

export interface PaymentQueueMetricsSnapshot {
  readonly waiting: number;
  readonly active: number;
  readonly delayed: number;
  readonly failed: number;
}

export interface GatewayAccountMetricsItem {
  readonly merchantAccountId: string;
  readonly provider: string;
  readonly displayName: string;
  readonly environment: string;
  readonly status: string;
  readonly healthStatus: string;
  readonly consecutiveFailures: number;
  readonly consecutiveSuccesses: number;
  readonly lastFailureCode: string | null;
  readonly circuitOpenUntil: Date | null;
}

export interface PaymentOperationalMetricsReadModel {
  readonly organizationId: string;
  readonly collectedAt: Date;
  readonly payments: {
    readonly last24hTotal: number;
    readonly last24hSucceeded: number;
    readonly last24hFailed: number;
    readonly activePendingOrProcessing: number;
    readonly requiresReconciliation: number;
  };
  readonly attempts: {
    readonly initiationPendingStale: number;
    readonly verifyPendingStale: number;
    readonly unknown: number;
    readonly manualReviewRequired: number;
  };
  readonly settlementRecoveries: {
    readonly pendingApply: number;
    readonly manualReviewRequired: number;
    readonly oldestPendingAgeSeconds: number | null;
  };
  readonly refunds: {
    readonly processingStale: number;
    readonly unknown: number;
    readonly manualActionRequired: number;
    readonly oldestUnresolvedAgeSeconds: number | null;
  };
  readonly callbacks: {
    readonly retryableFailed: number;
    readonly repeatedlyFailing: number;
  };
  readonly outbox: {
    readonly pending: number;
    readonly retryableFailure: number;
    readonly dead: number;
    readonly localLogAcknowledged: number;
    readonly published: number;
  };
  readonly gateways: readonly GatewayAccountMetricsItem[];
  readonly queues: {
    readonly reconciliation: PaymentQueueMetricsSnapshot | null;
    readonly expiration: PaymentQueueMetricsSnapshot | null;
    readonly outbox: PaymentQueueMetricsSnapshot | null;
  };
  readonly alertThresholds: {
    readonly staleAttemptGraceSeconds: number;
    readonly maxUnknownAttemptAgeSeconds: number;
    readonly maxRecoveryPendingCountWarning: number;
    readonly maxDeadOutboxCriticalCount: number;
    readonly maxFailedQueueJobsCriticalCount: number;
  };
}

export interface PaymentSettlementRecoveryInspectionItem {
  readonly id: string;
  readonly paymentId: string;
  readonly attemptId: string;
  readonly orderId: string;
  readonly provider: string;
  readonly merchantAccountId: string;
  readonly providerTransactionId: string;
  readonly verifiedAmountInToman: number;
  readonly status: string;
  readonly attempts: number;
  readonly nextRetryAt: Date;
  readonly failureCode: string | null;
  readonly updatedAt: Date;
}

export interface PaymentStuckRefundInspectionItem {
  readonly id: string;
  readonly paymentId: string;
  readonly orderId: string;
  readonly merchantAccountId: string;
  readonly provider: string;
  readonly amountInToman: number;
  readonly status: string;
  readonly sourceType: string;
  readonly reconcileAttempts: number;
  readonly nextReconcileAt: Date | null;
  readonly failureCode: string | null;
  readonly requestedAt: Date;
  readonly updatedAt: Date;
}

export interface PaymentDeliveryBacklogReadModel {
  readonly failedCallbacks: readonly {
    readonly id: string;
    readonly provider: string;
    readonly merchantAccountId: string;
    readonly paymentAttemptId: string | null;
    readonly eventKind: string;
    readonly status: string;
    readonly attemptCount: number;
    readonly lastErrorCode: string | null;
    readonly updatedAt: Date;
  }[];
  readonly failedOutboxEvents: readonly {
    readonly id: string;
    readonly eventType: string;
    readonly paymentId: string;
    readonly orderId: string;
    readonly status: string;
    readonly attempts: number;
    readonly deliverySink: string | null;
    readonly lastErrorCode: string | null;
    readonly nextAttemptAt: Date;
    readonly updatedAt: Date;
  }[];
}

export interface PaymentOperationsRepository {
  getOrganizationMetricsSnapshot(
    organizationId: string,
    input: { readonly now: Date; readonly staleAttemptGraceSeconds: number },
  ): Promise<
    Omit<PaymentOperationalMetricsReadModel, 'queues' | 'alertThresholds'>
  >;

  listSettlementRecoveries(
    organizationId: string,
  ): Promise<readonly PaymentSettlementRecoveryInspectionItem[]>;

  findOrganizationRecoveryById(
    organizationId: string,
    recoveryId: string,
  ): Promise<PaymentSettlementRecoveryRecord | null>;

  listStuckRefunds(
    organizationId: string,
  ): Promise<readonly PaymentStuckRefundInspectionItem[]>;

  listDeliveryBacklog(
    organizationId: string,
  ): Promise<PaymentDeliveryBacklogReadModel>;

  requeueFailedOutboxEvent(input: {
    readonly organizationId: string;
    readonly outboxId: string;
    readonly now: Date;
  }): Promise<{
    readonly id: string;
    readonly eventType: string;
    readonly status: string;
  } | null>;
}
