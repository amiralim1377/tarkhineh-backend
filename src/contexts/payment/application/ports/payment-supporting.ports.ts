import type { TransactionContext } from '../../../../shared/application/ports/transaction-runner.port.js';
import type { OrderPaymentSnapshot } from '../../../order/contracts/order-payment.contract.js';
import type { PaymentDomainEvent } from '../../domain/events/payment-domain-events.js';
import type {
  GatewayHealthStatus,
  MerchantAccountEnvironment,
} from '../../domain/types/payment.types.js';

export const GATEWAY_HEALTH_REPOSITORY_PORT = Symbol(
  'GATEWAY_HEALTH_REPOSITORY_PORT',
);
export const PAYMENT_CALLBACK_INBOX_REPOSITORY_PORT = Symbol(
  'PAYMENT_CALLBACK_INBOX_REPOSITORY_PORT',
);
export const PAYMENT_OUTBOX_REPOSITORY_PORT = Symbol(
  'PAYMENT_OUTBOX_REPOSITORY_PORT',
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

export interface PaymentCallbackInboxRepository {
  tryRecord(input: {
    readonly provider: string;
    readonly merchantAccountId: string;
    readonly paymentAttemptId: string | null;
    readonly deduplicationKey: string;
    readonly eventKind: 'CALLBACK' | 'WEBHOOK';
    readonly sanitizedSummary?: string | null;
    readonly now: Date;
  }): Promise<{ readonly isDuplicate: boolean }>;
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

  markPublished(id: string, workerId: string, now: Date): Promise<void>;

  markFailed(input: {
    readonly id: string;
    readonly workerId: string;
    readonly errorCode: string;
    readonly nextAttemptAt: Date;
    readonly maxAttempts: number;
    readonly now: Date;
  }): Promise<void>;
}

export interface PaymentRuntimeConfig {
  readonly defaultTimeoutSeconds: number;
  readonly staleAttemptGraceSeconds: number;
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
  ): Promise<readonly { readonly id: string; readonly organizationId: string }[]>;
}

export interface PaymentOrderPort {
  findOrderPaymentSnapshot(
    orderId: string,
    transactionContext?: TransactionContext,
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
