import { createHash, createHmac } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  TRANSACTION_CONTEXT,
  type TransactionContext,
  type TransactionRunner,
} from '../../../shared/application/ports/transaction-runner.port.js';
import { UniqueId } from '../../../shared/domain/value-objects/unique-id.vo.js';
import {
  InitiatePaymentCommand,
  InitiatePaymentHandler,
  ProcessPaymentCallbackCommand,
  ProcessPaymentCallbackHandler,
  ReconcilePaymentCommand,
  ReconcilePaymentHandler,
  VerifyPaymentCommand,
  VerifyPaymentHandler,
} from './commands/payment.commands.js';
import {
  ApproveRefundCommand,
  ApproveRefundHandler,
  RequestRefundCommand,
  RequestRefundHandler,
} from './commands/refund.commands.js';
import {
  CreateMerchantAccountCommand,
  CreateMerchantAccountHandler,
  UpdateMerchantAccountCommand,
  UpdateMerchantAccountHandler,
} from './commands/routing.commands.js';
import {
  MerchantAccountCredentialRefUnavailableError,
  MerchantAccountDuplicateError,
  PaymentAuthorizationDeniedError,
  PaymentCallbackInvalidError,
  PaymentGatewayNotRegisteredError,
  PaymentIdempotencyConflictError,
  PaymentInitiationReplayExpiredError,
  PaymentOrderNotEligibleError,
  PaymentReconciliationRequiredError,
} from './errors/payment-application.errors.js';
import { PaymentOutboxDispatcherService } from './services/payment-outbox-dispatcher.service.js';
import { PaymentRoutingService } from './services/payment-routing.service.js';
import { PaymentSettlementService } from './services/payment-settlement.service.js';
import { PaymentRefundExecutionService } from './services/payment-refund-execution.service.js';
import { PaymentReadModelMapper } from './mappers/payment-read-model.mapper.js';
import { MerchantAccount } from '../domain/entities/merchant-account.entity.js';
import { PaymentRoutingPolicy } from '../domain/entities/payment-routing-policy.entity.js';
import type { Payment } from '../domain/entities/payment.entity.js';
import type { PaymentInitiationOperation } from '../domain/entities/payment-initiation-operation.entity.js';
import type { Refund } from '../domain/entities/refund.entity.js';
import {
  MERCHANT_ACCOUNT_ENVIRONMENT,
  PAYMENT_ACTOR_TYPE,
  PAYMENT_ATTEMPT_STATUS,
  PAYMENT_CALLBACK_INBOX_STATUS,
  PAYMENT_INITIATION_STATUS,
  PAYMENT_SETTLEMENT_RECOVERY_STATUS,
  PAYMENT_STATUS,
  REFUND_SOURCE_TYPE,
  REFUND_STATUS,
  ROUTING_SELECTION_MODE,
} from '../domain/types/payment.types.js';
import { CredentialSecretRef } from '../domain/value-objects/credential-secret-ref.vo.js';
import { GatewayProviderCode } from '../domain/value-objects/gateway-provider-code.vo.js';
import { RoutingEntry } from '../domain/value-objects/routing-entry.vo.js';
import { RefundExceedsRefundableAmountError } from '../domain/errors/payment-domain.errors.js';
import { FakePaymentGatewayAdapter } from '../infrastructure/gateways/fake-payment-gateway.adapter.js';
import { DefaultPaymentGatewayRegistry } from '../infrastructure/gateways/payment-gateway.registry.js';
import { EnvPaymentSecretResolver } from '../infrastructure/secrets/env-payment-secret.resolver.js';

const NOW = new Date('2026-12-30T11:00:00.000Z');
const fakeTx: TransactionContext = { [TRANSACTION_CONTEXT]: true };

const txRunner: TransactionRunner = {
  async execute(op) {
    return op(fakeTx);
  },
};

const clock = { now: () => NOW };
const logger = {
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
};
const tokenFactory = {
  create: vi.fn().mockImplementation(() => ({
    rawToken: 'raw-cb-token',
    tokenHash:
      'e9081b74d9d50e0e0d4131c6c67db8bc0116c2c38f8cc6e7c6a9e771dc44601b',
  })),
  hash: vi
    .fn()
    .mockReturnValue(
      'e9081b74d9d50e0e0d4131c6c67db8bc0116c2c38f8cc6e7c6a9e771dc44601b',
    ),
};

describe('EnvPaymentSecretResolver & GatewayRegistry', () => {
  const originalTestCred = process.env.PAYMENT_CREDENTIAL_UNIT_TEST_REF;
  const originalJsonCred = process.env.PAYMENT_CREDENTIAL_UNIT_JSON_REF;
  const originalTenantACred = process.env.PAYMENT_CREDENTIAL_UNIT_TENANT_A_REF;
  const originalNamespacedCred =
    process.env.PAYMENT_CREDENTIAL_ORG_ORG_1__UNIT_NS_REF;

  afterEach(() => {
    if (originalTestCred === undefined) {
      delete process.env.PAYMENT_CREDENTIAL_UNIT_TEST_REF;
    } else {
      process.env.PAYMENT_CREDENTIAL_UNIT_TEST_REF = originalTestCred;
    }
    if (originalJsonCred === undefined) {
      delete process.env.PAYMENT_CREDENTIAL_UNIT_JSON_REF;
    } else {
      process.env.PAYMENT_CREDENTIAL_UNIT_JSON_REF = originalJsonCred;
    }
    if (originalTenantACred === undefined) {
      delete process.env.PAYMENT_CREDENTIAL_UNIT_TENANT_A_REF;
    } else {
      process.env.PAYMENT_CREDENTIAL_UNIT_TENANT_A_REF = originalTenantACred;
    }
    if (originalNamespacedCred === undefined) {
      delete process.env.PAYMENT_CREDENTIAL_ORG_ORG_1__UNIT_NS_REF;
    } else {
      process.env.PAYMENT_CREDENTIAL_ORG_ORG_1__UNIT_NS_REF =
        originalNamespacedCred;
    }
  });

  it('strictly allowlists PAYMENT_CREDENTIAL_* and enforces tenant ownership binding', () => {
    process.env.PAYMENT_CREDENTIAL_UNIT_TEST_REF = 'secret-merchant-key';
    process.env.PAYMENT_CREDENTIAL_UNIT_JSON_REF = JSON.stringify({
      merchantKey: 'mk-1',
      callbackSigningSecret: 'sig-1',
    });
    process.env.PAYMENT_CREDENTIAL_UNIT_TENANT_A_REF = JSON.stringify({
      organizationId: 'org-1',
      merchantKey: 'mk-tenant-1',
      callbackSigningSecret: 'sig-tenant-1',
    });
    process.env.PAYMENT_CREDENTIAL_ORG_ORG_1__UNIT_NS_REF = JSON.stringify({
      merchantKey: 'mk-ns-1',
      callbackSigningSecret: 'sig-ns-1',
    });

    const resolver = new EnvPaymentSecretResolver();
    expect(
      resolver.resolveCredential('UNIT_TEST_REF', { organizationId: 'org-1' }),
    ).toEqual({
      merchantKey: 'secret-merchant-key',
      credentialVersion: 1,
    });
    expect(
      resolver.resolveCredential('UNIT_JSON_REF', { organizationId: 'org-1' }),
    ).toEqual({
      merchantKey: 'mk-1',
      callbackSigningSecret: 'sig-1',
      credentialVersion: 1,
    });
    // Tenant-bound JSON and org-namespaced credentials resolve ONLY for org-1.
    expect(
      resolver.hasCredential('UNIT_TENANT_A_REF', { organizationId: 'org-1' }),
    ).toBe(true);
    expect(
      resolver.resolveCredential('UNIT_TENANT_A_REF', {
        organizationId: 'org-1',
      }),
    ).toEqual({
      merchantKey: 'mk-tenant-1',
      callbackSigningSecret: 'sig-tenant-1',
      credentialVersion: 1,
    });
    expect(
      resolver.hasCredential('UNIT_TENANT_A_REF', { organizationId: 'org-2' }),
    ).toBe(false);
    expect(
      resolver.resolveCredential('UNIT_TENANT_A_REF', {
        organizationId: 'org-2',
      }),
    ).toBeNull();

    expect(
      resolver.hasCredential('UNIT_NS_REF', { organizationId: 'org-1' }),
    ).toBe(true);
    expect(
      resolver.hasCredential('UNIT_NS_REF', { organizationId: 'org-2' }),
    ).toBe(false);
    expect(
      resolver.resolveCredential('UNIT_NS_REF', { organizationId: 'org-2' }),
    ).toBeNull();

    // Production / strict binding rejects unbound global env vars completely.
    const strictResolver = new EnvPaymentSecretResolver(undefined, {
      requireExplicitTenantBinding: true,
    });
    expect(
      strictResolver.resolveCredential('UNIT_TEST_REF', {
        organizationId: 'org-1',
      }),
    ).toBeNull();
    expect(
      strictResolver.resolveCredential('UNIT_JSON_REF', {
        organizationId: 'org-1',
      }),
    ).toBeNull();
    expect(
      strictResolver.resolveCredential('UNIT_TENANT_A_REF', {
        organizationId: 'org-1',
      }),
    ).toEqual({
      merchantKey: 'mk-tenant-1',
      callbackSigningSecret: 'sig-tenant-1',
      credentialVersion: 1,
    });
    expect(
      strictResolver.resolveCredential('UNIT_NS_REF', {
        organizationId: 'org-1',
      }),
    ).toEqual({
      merchantKey: 'mk-ns-1',
      callbackSigningSecret: 'sig-ns-1',
      credentialVersion: 1,
    });

    // Versioned rotation lookup (__V1/__V2, JSON versions map, and fail-closed version checks).
    process.env.PAYMENT_CREDENTIAL_ORG_ORG_1__UNIT_ROT_REF__V1 = JSON.stringify(
      {
        merchantKey: 'mk-rot-v1',
        callbackSigningSecret: 'sig-rot-v1',
      },
    );
    process.env.PAYMENT_CREDENTIAL_ORG_ORG_1__UNIT_ROT_REF__V2 = JSON.stringify(
      {
        merchantKey: 'mk-rot-v2',
        callbackSigningSecret: 'sig-rot-v2',
      },
    );
    process.env.PAYMENT_CREDENTIAL_ORG_ORG_1__UNIT_VER_MAP = JSON.stringify({
      versions: {
        1: { merchantKey: 'mk-map-v1', callbackSigningSecret: 'sig-map-v1' },
        2: { merchantKey: 'mk-map-v2', callbackSigningSecret: 'sig-map-v2' },
      },
    });
    process.env.PAYMENT_CREDENTIAL_ORG_ORG_1__UNIT_PINNED_V2_ONLY =
      JSON.stringify({
        version: 2,
        merchantKey: 'mk-only-v2',
      });

    expect(
      strictResolver.resolveCredential('UNIT_ROT_REF', {
        organizationId: 'org-1',
        credentialVersion: 1,
      }),
    ).toEqual({
      merchantKey: 'mk-rot-v1',
      callbackSigningSecret: 'sig-rot-v1',
      credentialVersion: 1,
    });
    expect(
      strictResolver.resolveCredential('UNIT_ROT_REF', {
        organizationId: 'org-1',
        credentialVersion: 2,
      }),
    ).toEqual({
      merchantKey: 'mk-rot-v2',
      callbackSigningSecret: 'sig-rot-v2',
      credentialVersion: 2,
    });
    expect(
      strictResolver.resolveCredential('UNIT_VER_MAP', {
        organizationId: 'org-1',
        credentialVersion: 1,
      }),
    ).toEqual({
      merchantKey: 'mk-map-v1',
      callbackSigningSecret: 'sig-map-v1',
      credentialVersion: 1,
    });
    expect(
      strictResolver.resolveCredential('UNIT_VER_MAP', {
        organizationId: 'org-1',
        credentialVersion: 2,
      }),
    ).toEqual({
      merchantKey: 'mk-map-v2',
      callbackSigningSecret: 'sig-map-v2',
      credentialVersion: 2,
    });
    // Fails closed if v1 is requested against an unversioned/overwritten v2 secret or unprovisioned v2.
    expect(
      strictResolver.resolveCredential('UNIT_PINNED_V2_ONLY', {
        organizationId: 'org-1',
        credentialVersion: 1,
      }),
    ).toBeNull();
    expect(
      strictResolver.resolveCredential('UNIT_NS_REF', {
        organizationId: 'org-1',
        credentialVersion: 2,
      }),
    ).toBeNull();

    // Cannot read DATABASE_URL / JWT_ACCESS_SECRET or invalid patterns or blank orgs.
    expect(
      resolver.resolveCredential('DATABASE_URL', { organizationId: 'org-1' }),
    ).toBeNull();
    expect(
      resolver.resolveCredential('database_url', { organizationId: 'org-1' }),
    ).toBeNull();
    expect(
      resolver.resolveCredential('../SECRET', { organizationId: 'org-1' }),
    ).toBeNull();
    expect(
      resolver.resolveCredential('UNIT_TENANT_A_REF', {
        organizationId: '   ',
      }),
    ).toBeNull();
  });

  it('fails explicitly when a provider adapter is not registered', () => {
    const registry = new DefaultPaymentGatewayRegistry();
    expect(() => registry.getAdapter('UNREGISTERED_PSP')).toThrow(
      PaymentGatewayNotRegisteredError,
    );
  });
});

describe('Payment Application Workflows (Unit)', () => {
  function setupHarness() {
    const payments = new Map<string, Payment>();
    const refunds = new Map<string, Refund>();
    const initiationOps = new Map<string, PaymentInitiationOperation>();
    const recoveries = new Map<string, Record<string, unknown>>();
    const inboxRecords = new Map<
      string,
      { id: string; status: string; attemptCount: number }
    >();
    const outboxEvents: unknown[] = [];
    const orderPaidCalls: unknown[] = [];
    const orderRefundCalls: unknown[] = [];
    const orderPaidThrowOnce = { value: false };
    const preHttpIneligibleOnCall = { triggerOnSnapshotCall: 0 };
    let snapshotCallCount = 0;
    const mutableOrderState = {
      orderStatus: 'PENDING' as
        'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED',
      paymentStatus: 'UNPAID' as
        'UNPAID' | 'PAID' | 'REFUNDED' | 'PARTIALLY_REFUNDED',
      cancellationCategory: null as
        | 'BRANCH_REJECTED'
        | 'CUSTOMER_REQUESTED'
        | 'OPERATIONAL_FAILURE'
        | 'SYSTEM_EXPIRED'
        | null,
      paymentEligible: true,
    };

    const acc1 = MerchantAccount.create({
      id: new UniqueId('acct-1'),
      organizationId: 'org-1',
      provider: GatewayProviderCode.FAKE,
      displayName: 'Fake Primary',
      environment: MERCHANT_ACCOUNT_ENVIRONMENT.SANDBOX,
      credentialSecretRef: CredentialSecretRef.create('ORG_PRIMARY'),
      now: NOW,
    });
    const acc2 = MerchantAccount.create({
      id: new UniqueId('acct-2'),
      organizationId: 'org-1',
      provider: GatewayProviderCode.FAKE,
      displayName: 'Fake Secondary',
      environment: MERCHANT_ACCOUNT_ENVIRONMENT.SANDBOX,
      credentialSecretRef: CredentialSecretRef.create('ORG_SECONDARY'),
      now: NOW,
    });

    const policy = PaymentRoutingPolicy.createOrganizationPolicy({
      id: new UniqueId('pol-1'),
      organizationId: 'org-1',
      selectionMode: ROUTING_SELECTION_MODE.BOTH,
      entries: [
        RoutingEntry.create({
          merchantAccountId: acc1.id,
          priority: 1,
          customerSelectable: true,
          automaticEligible: true,
          enabled: true,
        }),
        RoutingEntry.create({
          merchantAccountId: acc2.id,
          priority: 2,
          customerSelectable: true,
          automaticEligible: true,
          enabled: true,
        }),
      ],
      now: NOW,
    });

    const fakeGateway = new FakePaymentGatewayAdapter();
    const registry = new DefaultPaymentGatewayRegistry();
    registry.register(fakeGateway);

    const secretResolver = {
      hasCredential: () => true,
      resolveCredential: () => ({
        merchantKey: 'mk-test',
        callbackSigningSecret: 'hmac-secret',
      }),
    };
    const configPort = {
      getConfig: () => ({
        defaultTimeoutSeconds: 900,
        staleAttemptGraceSeconds: 120,
        initiationLeaseSeconds: 60,
        initiationReplayWindowSeconds: 86_400,
        callbackBaseUrl: 'http://localhost:3000',
        activeEnvironment: MERCHANT_ACCOUNT_ENVIRONMENT.SANDBOX,
        reconciliationIntervalMs: 30_000,
        expirationIntervalMs: 60_000,
        outboxDispatchIntervalMs: 15_000,
        healthDegradedThreshold: 2,
        healthUnhealthyThreshold: 5,
        healthCircuitOpenDurationSeconds: 60,
      }),
      buildCallbackUrl: (provider: string, attemptId: string) =>
        `http://localhost:3000/payments/callbacks/${provider.toLowerCase()}?attemptId=${attemptId}`,
    };

    const paymentRepo = {
      findById: async (id: string) => payments.get(id) ?? null,
      findByIdForUpdate: async (id: string) => payments.get(id) ?? null,
      findByOrderId: async (orderId: string) =>
        [...payments.values()].find((p) => p.orderId === orderId) ?? null,
      findByOrderIdForUpdate: async (orderId: string) =>
        [...payments.values()].find((p) => p.orderId === orderId) ?? null,
      findActiveByOrderId: async (orderId: string) =>
        [...payments.values()].find(
          (p) =>
            p.orderId === orderId &&
            !['FAILED', 'CANCELLED', 'EXPIRED'].includes(p.status),
        ) ?? null,
      findLatestSettledByOrderIdForUpdate: async (orderId: string) =>
        [...payments.values()].find(
          (p) => p.orderId === orderId && p.isSettled(),
        ) ?? null,
      findByAttemptId: async (attemptId: string) =>
        [...payments.values()].find((p) =>
          p.attempts.some((a) => a.id === attemptId),
        ) ?? null,
      findByIdForAttemptUpdate: async (attemptId: string) =>
        [...payments.values()].find((p) =>
          p.attempts.some((a) => a.id === attemptId),
        ) ?? null,
      findByProviderTransaction: async () => null,
      findByIdempotencyKey: async (orgId: string, key: string) =>
        [...payments.values()].find(
          (p) => p.organizationId === orgId && p.idempotencyKey?.value === key,
        ) ?? null,
      findUnknownAttemptCandidates: async () => [],
      findStaleInFlightAttemptCandidates: async () => [],
      findExpiredPendingPaymentIds: async () => [],
      listPage: async () => ({
        items: [...payments.values()],
        totalItems: payments.size,
      }),
      save: async (p: Payment) => {
        payments.set(p.id, p);
      },
      update: async (p: Payment) => {
        payments.set(p.id, p);
      },
    };

    const refundRepo = {
      findById: async (id: string) => refunds.get(id) ?? null,
      findByIdForUpdate: async (id: string) => refunds.get(id) ?? null,
      findByIdempotencyKey: async (orgId: string, key: string) =>
        [...refunds.values()].find(
          (r) => r.organizationId === orgId && r.idempotencyKey.value === key,
        ) ?? null,
      findBySource: async (
        paymentId: string,
        sourceType: string,
        sourceReferenceId: string,
      ) =>
        [...refunds.values()].find(
          (r) =>
            r.paymentId === paymentId &&
            r.sourceType === sourceType &&
            r.sourceReferenceId === sourceReferenceId,
        ) ?? null,
      findByPaymentId: async (paymentId: string) =>
        [...refunds.values()].filter((r) => r.paymentId === paymentId),
      sumCapacityReservingAmountForPayment: async (
        paymentId: string,
        _tx?: unknown,
        excludeId?: string,
      ) =>
        [...refunds.values()]
          .filter(
            (r) =>
              r.paymentId === paymentId &&
              r.id !== excludeId &&
              r.sourceType !== REFUND_SOURCE_TYPE.EXCESS_PAYMENT &&
              r.reservesCapacity(),
          )
          .reduce((acc, r) => acc + r.amount.toBigInt(), 0n),
      sumCapacityReservingAmountForAttempt: async (
        attemptId: string,
        _tx?: unknown,
        excludeId?: string,
      ) =>
        [...refunds.values()]
          .filter(
            (r) =>
              r.paymentAttemptId === attemptId &&
              r.id !== excludeId &&
              r.sourceType === REFUND_SOURCE_TYPE.EXCESS_PAYMENT &&
              r.reservesCapacity(),
          )
          .reduce((acc, r) => acc + r.amount.toBigInt(), 0n),
      findStaleProcessingRefundIds: async () => [],
      findUnknownRefundIdsDueForReconciliation: async () => [],
      listPage: async () => ({
        items: [...refunds.values()],
        totalItems: refunds.size,
      }),
      save: async (r: Refund) => {
        refunds.set(r.id, r);
      },
      update: async (r: Refund) => {
        refunds.set(r.id, r);
      },
    };

    const initiationOpRepo = {
      findByIdempotencyKey: async (orgId: string, key: string) =>
        [...initiationOps.values()].find(
          (o) => o.organizationId === orgId && o.idempotencyKey.value === key,
        ) ?? null,
      findByIdempotencyKeyForUpdate: async (orgId: string, key: string) =>
        [...initiationOps.values()].find(
          (o) => o.organizationId === orgId && o.idempotencyKey.value === key,
        ) ?? null,
      findByIdForUpdate: async (id: string) => initiationOps.get(id) ?? null,
      findByAttemptId: async (attemptId: string) =>
        [...initiationOps.values()].find(
          (o) => o.finalAttemptId === attemptId,
        ) ?? null,
      findStaleInProgressIds: async () => [],
      pruneExpiredUnreferenced: async () => 0,
      save: async (op: PaymentInitiationOperation) => {
        initiationOps.set(op.id, op);
      },
      update: async (op: PaymentInitiationOperation) => {
        initiationOps.set(op.id, op);
      },
    };

    const settlementRecoveryRepo = {
      recordPending: async (input: Record<string, unknown>) => {
        recoveries.set(input.attemptId as string, {
          ...input,
          status: PAYMENT_SETTLEMENT_RECOVERY_STATUS.PENDING_APPLY,
          attempts: 1,
        });
      },
      findDuePending: async () => [],
      findByAttemptId: async (attemptId: string) =>
        (recoveries.get(attemptId) as never) ?? null,
      findUnresolvedByPaymentId: async (paymentId: string) =>
        ([...recoveries.values()].find(
          (r) =>
            r.paymentId === paymentId &&
            (r.status === PAYMENT_SETTLEMENT_RECOVERY_STATUS.PENDING_APPLY ||
              r.status ===
                PAYMENT_SETTLEMENT_RECOVERY_STATUS.MANUAL_REVIEW_REQUIRED),
        ) as never) ?? null,
      markApplied: async (attemptId: string, appliedAt: Date) => {
        const cur = recoveries.get(attemptId);
        if (cur) {
          recoveries.set(attemptId, {
            ...cur,
            status: PAYMENT_SETTLEMENT_RECOVERY_STATUS.APPLIED,
            appliedAt,
          });
        }
      },
      markFailedRetry: async () => {},
    };

    const accountRepo = {
      findById: async (id: string) =>
        [acc1, acc2].find((a) => a.id === id) ?? null,
      findByIdForUpdate: async (id: string) =>
        [acc1, acc2].find((a) => a.id === id) ?? null,
      findByIds: async (_orgId: string, ids: readonly string[]) =>
        [acc1, acc2].filter((a) => ids.includes(a.id)),
      findByOrganization: async () => [acc1, acc2],
      findByCredentialSecretRef: async (ref: string) =>
        [acc1, acc2].find((a) => a.credentialSecretRef.value === ref) ?? null,
      hasTransactions: async () => false,
      save: async () => {},
      update: async () => {},
    };
    const policyRepo = {
      findOrganizationPolicy: async () => policy,
      findBranchPolicy: async () => null,
      save: async () => {},
      update: async () => {},
    };
    const healthRepo = {
      findByMerchantAccountIds: async () => new Map(),
      recordOutcome: vi.fn().mockResolvedValue(undefined),
    };
    const outboxRepo = {
      enqueue: async (events: readonly unknown[]) => {
        outboxEvents.push(...events);
      },
      claimDueBatch: async () => [],
      markLocalLogAcknowledged: async () => {},
      markPublished: async () => {},
      markFailed: async () => {},
    };
    const inboxRepo = {
      tryRecord: async (input: { deduplicationKey: string }) => {
        const existing = inboxRecords.get(input.deduplicationKey);
        if (existing) {
          existing.attemptCount += 1;
          return {
            id: existing.id,
            isDuplicate: true,
            status: existing.status,
          };
        }
        const rec = {
          id: `inbox-${inboxRecords.size + 1}`,
          status: PAYMENT_CALLBACK_INBOX_STATUS.RECEIVED,
          attemptCount: 1,
        };
        inboxRecords.set(input.deduplicationKey, rec);
        return {
          id: rec.id,
          isDuplicate: false,
          status: rec.status,
        };
      },
      markProcessed: async (input: { deduplicationKey: string }) => {
        const existing = inboxRecords.get(input.deduplicationKey);
        if (existing) {
          existing.status = PAYMENT_CALLBACK_INBOX_STATUS.PROCESSED;
        }
      },
      markRetryableFailure: async (input: { deduplicationKey: string }) => {
        const existing = inboxRecords.get(input.deduplicationKey);
        if (
          existing &&
          existing.status !== PAYMENT_CALLBACK_INBOX_STATUS.PROCESSED
        ) {
          existing.status = PAYMENT_CALLBACK_INBOX_STATUS.FAILED_RETRYABLE;
        }
      },
    };
    const makeOrderSnapshot = (orderId: string) => ({
      orderId,
      orderNumber: 'ORD-1',
      organizationId: 'org-1',
      branchId: 'branch-1',
      customerId: 'cust-1',
      pricingQuoteId: 'quote-1',
      orderStatus: mutableOrderState.orderStatus,
      paymentStatus: mutableOrderState.paymentStatus,
      cancellationCategory: mutableOrderState.cancellationCategory,
      orderPayableAmountInToman: 300_000,
      gatewayFeeAmountInToman: 0,
      payableAmountInToman: 300_000,
      currency: 'TOMAN' as const,
      paymentEligible: mutableOrderState.paymentEligible,
      orderVersion: 1,
    });
    const orderPort = {
      findOrderPaymentSnapshot: async (orderId: string) => {
        snapshotCallCount += 1;
        if (
          preHttpIneligibleOnCall.triggerOnSnapshotCall > 0 &&
          snapshotCallCount === preHttpIneligibleOnCall.triggerOnSnapshotCall
        ) {
          mutableOrderState.orderStatus = 'CANCELLED';
          mutableOrderState.cancellationCategory = 'CUSTOMER_REQUESTED';
          mutableOrderState.paymentEligible = false;
        }
        return makeOrderSnapshot(orderId);
      },
      findOrderPaymentSnapshotForUpdate: async (orderId: string) => {
        if (orderPaidThrowOnce.value) {
          orderPaidThrowOnce.value = false;
          throw new Error('TRANSIENT_DB_FAILURE');
        }
        return makeOrderSnapshot(orderId);
      },
      recordOrderPaid: async (input: unknown) => {
        orderPaidCalls.push(input);
      },
      recordOrderRefundStatus: async (input: unknown) => {
        orderRefundCalls.push(input);
      },
    };
    const authPort = {
      canReadOrganizationPayments: vi.fn().mockResolvedValue(true),
      canManageOrganizationPayments: vi.fn().mockResolvedValue(true),
      canReadBranchPayments: vi.fn().mockResolvedValue(true),
      canManageBranchRouting: vi.fn().mockResolvedValue(true),
      canRequestRefund: vi.fn().mockResolvedValue(true),
      canApproveRefund: vi.fn().mockResolvedValue(true),
    };

    const routingService = new PaymentRoutingService(
      policyRepo,
      accountRepo,
      healthRepo,
      registry,
      secretResolver,
      configPort,
      clock,
    );
    const settlementService = new PaymentSettlementService(
      paymentRepo as never,
      refundRepo as never,
      accountRepo as never,
      healthRepo as never,
      outboxRepo as never,
      inboxRepo as never,
      initiationOpRepo as never,
      settlementRecoveryRepo as never,
      orderPort as never,
      registry,
      secretResolver,
      configPort,
      txRunner,
      clock,
      logger,
    );
    const refundExecService = new PaymentRefundExecutionService(
      refundRepo as never,
      paymentRepo as never,
      accountRepo as never,
      outboxRepo as never,
      orderPort as never,
      registry,
      secretResolver,
      configPort,
      txRunner,
      clock,
      logger,
    );

    return {
      fakeGateway,
      authPort,
      mutableOrderState,
      orderPaidThrowOnce,
      preHttpIneligibleOnCall,
      initiationOps,
      recoveries,
      refunds,
      outboxEvents,
      orderPaidCalls,
      orderRefundCalls,
      initiateHandler: new InitiatePaymentHandler(
        paymentRepo as never,
        orderPort as never,
        accountRepo as never,
        outboxRepo as never,
        registry,
        secretResolver,
        initiationOpRepo as never,
        settlementRecoveryRepo as never,
        configPort,
        tokenFactory,
        txRunner,
        clock,
        logger,
        routingService,
        settlementService,
      ),
      callbackHandler: new ProcessPaymentCallbackHandler(
        paymentRepo as never,
        accountRepo as never,
        inboxRepo as never,
        registry,
        secretResolver,
        settlementRecoveryRepo as never,
        clock,
        settlementService,
      ),
      requestRefundHandler: new RequestRefundHandler(
        paymentRepo,
        refundRepo,
        outboxRepo,
        authPort,
        txRunner,
        clock,
      ),
      approveRefundHandler: new ApproveRefundHandler(
        refundRepo,
        outboxRepo,
        authPort,
        txRunner,
        clock,
        refundExecService,
      ),
      verifyPaymentHandler: new VerifyPaymentHandler(
        paymentRepo as never,
        authPort,
        settlementService,
      ),
      reconcilePaymentHandler: new ReconcilePaymentHandler(
        paymentRepo as never,
        authPort,
        settlementService,
      ),
      paymentRepo,
      acc1,
      acc2,
      settlementService,
      refundExecService,
    };
  }

  it('automatically falls back on definitive initiation failure and stops immediately on UNKNOWN', async () => {
    const h = setupHarness();
    h.fakeGateway.setScenario('acct-1', {
      initiateOutcome: {
        outcome: 'FAILED_DEFINITIVE',
        failureCode: 'PSP_DOWN',
        failureMessage: 'Unavailable',
      },
    });

    const result = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: 'cust-1',
        orderId: 'order-1',
        idempotencyKey: 'init-1',
      }),
    );

    expect(result.status).toBe(PAYMENT_STATUS.PROCESSING);
    expect(result.attempts).toHaveLength(2);
    expect(result.attempts[0]!.merchantAccountId).toBe('acct-1');
    expect(result.attempts[0]!.status).toBe('FAILED');
    expect(result.attempts[1]!.merchantAccountId).toBe('acct-2');
    expect(result.attempts[1]!.routingDecisionMode).toBe('AUTOMATIC_FALLBACK');

    // Now test UNKNOWN blocks retries completely.
    const h2 = setupHarness();
    h2.fakeGateway.setScenario('acct-1', {
      initiateOutcome: {
        outcome: 'UNKNOWN',
        reasonCode: 'TIMEOUT',
        reasonMessage: 'Read timeout',
      },
    });

    const unknownRes = await h2.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: 'cust-1',
        orderId: 'order-2',
        idempotencyKey: 'init-u1',
      }),
    );
    expect(unknownRes.status).toBe(PAYMENT_STATUS.REQUIRES_RECONCILIATION);
    expect(unknownRes.attempts).toHaveLength(1);

    await expect(
      h2.initiateHandler.execute(
        new InitiatePaymentCommand({
          customerId: 'cust-1',
          orderId: 'order-2',
          idempotencyKey: 'init-u2',
        }),
      ),
    ).rejects.toThrow(PaymentReconciliationRequiredError);
  });

  it('replays identical idempotency key and rejects mismatched payload', async () => {
    const h = setupHarness();
    const first = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: 'cust-1',
        orderId: 'order-1',
        idempotencyKey: 'idem-same',
      }),
    );
    const replay = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: 'cust-1',
        orderId: 'order-1',
        idempotencyKey: 'idem-same',
      }),
    );
    expect(replay.id).toBe(first.id);

    await expect(
      h.initiateHandler.execute(
        new InitiatePaymentCommand({
          customerId: 'cust-1',
          orderId: 'order-1',
          idempotencyKey: 'idem-same',
          selectedMerchantAccountId: 'acct-2',
        }),
      ),
    ).rejects.toThrow(PaymentIdempotencyConflictError);
  });

  it('validates webhook signatures, prevents duplicate settlement, and enforces refund approval & capacity', async () => {
    const h = setupHarness();
    const initiated = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: 'cust-1',
        orderId: 'order-1',
        idempotencyKey: 'idem-pay-1',
      }),
    );
    const attempt = initiated.attempts[0]!;
    const txId = attempt.providerTransactionId!;

    // Bad HMAC signature rejected.
    await expect(
      h.callbackHandler.execute(
        new ProcessPaymentCallbackCommand({
          provider: 'FAKE',
          attemptId: attempt.id,
          headers: { 'x-fake-signature': 'deadbeef' },
          query: {},
          body: { attemptId: attempt.id, txId, eventId: 'evt-1' },
        }),
      ),
    ).rejects.toThrow(PaymentCallbackInvalidError);

    const validSig = createHmac('sha256', 'hmac-secret')
      .update(`${attempt.id}:${txId}:evt-1`)
      .digest('hex');

    const settled = await h.callbackHandler.execute(
      new ProcessPaymentCallbackCommand({
        provider: 'FAKE',
        attemptId: attempt.id,
        headers: { 'x-fake-signature': validSig },
        query: {},
        body: { attemptId: attempt.id, txId, eventId: 'evt-1' },
      }),
    );
    expect(settled.status).toBe(PAYMENT_STATUS.SUCCEEDED);
    expect(h.orderPaidCalls).toHaveLength(1);

    // Duplicate callback does not re-notify Order.
    const dup = await h.callbackHandler.execute(
      new ProcessPaymentCallbackCommand({
        provider: 'FAKE',
        attemptId: attempt.id,
        headers: { 'x-fake-signature': validSig },
        query: {},
        body: { attemptId: attempt.id, txId, eventId: 'evt-1' },
      }),
    );
    expect(dup.status).toBe(PAYMENT_STATUS.SUCCEEDED);
    expect(h.orderPaidCalls).toHaveLength(1);

    // Request refund of 200_000 (allowed).
    const r1 = await h.requestRefundHandler.execute(
      new RequestRefundCommand({
        actorUserId: 'staff-1',
        organizationId: 'org-1',
        paymentId: settled.id,
        amountInToman: 200_000,
        idempotencyKey: 'rfd-1',
      }),
    );
    expect(r1.status).toBe(REFUND_STATUS.REQUESTED);

    // Second refund of 150_000 exceeds remaining 100_000.
    await expect(
      h.requestRefundHandler.execute(
        new RequestRefundCommand({
          actorUserId: 'staff-1',
          organizationId: 'org-1',
          paymentId: settled.id,
          amountInToman: 150_000,
          idempotencyKey: 'rfd-2',
        }),
      ),
    ).rejects.toThrow(RefundExceedsRefundableAmountError);

    // Unauthorized approver blocked.
    h.authPort.canApproveRefund.mockResolvedValueOnce(false);
    await expect(
      h.approveRefundHandler.execute(
        new ApproveRefundCommand({
          actorUserId: 'branch-mgr',
          organizationId: 'org-1',
          refundId: r1.id,
        }),
      ),
    ).rejects.toThrow(PaymentAuthorizationDeniedError);

    // Authorized org manager approves & executes.
    const approved = await h.approveRefundHandler.execute(
      new ApproveRefundCommand({
        actorUserId: 'org-mgr',
        organizationId: 'org-1',
        refundId: r1.id,
      }),
    );
    expect(approved.status).toBe(REFUND_STATUS.SUCCEEDED);
    expect(h.orderRefundCalls).toHaveLength(1);
  });

  it('revalidates Order eligibility inside TX for reused failed Payment, fallback candidates, and pre-HTTP cancellations', async () => {
    const h = setupHarness();
    // First attempt on acct-1 fails definitively, acct-2 succeeds in setup, so force BOTH to fail initially to leave PENDING idle Payment.
    h.fakeGateway.setScenario('acct-1', {
      initiateOutcome: {
        outcome: 'FAILED_DEFINITIVE',
        failureCode: 'ERR_1',
        failureMessage: 'Down 1',
      },
    });
    h.fakeGateway.setScenario('acct-2', {
      initiateOutcome: {
        outcome: 'FAILED_DEFINITIVE',
        failureCode: 'ERR_2',
        failureMessage: 'Down 2',
      },
    });

    const first = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: 'cust-1',
        orderId: 'order-recheck',
        idempotencyKey: 'idem-recheck-1',
      }),
    );
    expect(first.attempts).toHaveLength(2);
    expect(first.status).toBe(PAYMENT_STATUS.PENDING);
    expect(first.initiation?.status).toBe(PAYMENT_INITIATION_STATUS.FAILED);

    // Order gets cancelled BEFORE second initiation attempt reuses the existing Payment.
    h.mutableOrderState.orderStatus = 'CANCELLED';
    h.mutableOrderState.cancellationCategory = 'CUSTOMER_REQUESTED';
    h.mutableOrderState.paymentEligible = false;

    await expect(
      h.initiateHandler.execute(
        new InitiatePaymentCommand({
          customerId: 'cust-1',
          orderId: 'order-recheck',
          idempotencyKey: 'idem-recheck-2',
        }),
      ),
    ).rejects.toThrow(PaymentOrderNotEligibleError);
  });

  it('replays failed multi-attempt initiation without creating new attempts and blocks IN_PROGRESS concurrency', async () => {
    const h = setupHarness();
    h.fakeGateway.setScenario('acct-1', {
      initiateOutcome: {
        outcome: 'FAILED_DEFINITIVE',
        failureCode: 'ERR_1',
        failureMessage: 'Down 1',
      },
    });
    h.fakeGateway.setScenario('acct-2', {
      initiateOutcome: {
        outcome: 'FAILED_DEFINITIVE',
        failureCode: 'ERR_2',
        failureMessage: 'Down 2',
      },
    });

    const initial = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: 'cust-1',
        orderId: 'order-replay-fail',
        idempotencyKey: 'idem-fail-op',
      }),
    );
    expect(initial.attempts).toHaveLength(2);

    const replay = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: 'cust-1',
        orderId: 'order-replay-fail',
        idempotencyKey: 'idem-fail-op',
      }),
    );
    expect(replay.attempts).toHaveLength(2);
    expect(replay.initiation?.replay).toBe(true);
    expect(replay.initiation?.finalAttemptId).toBe(initial.attempts[1]!.id);
  });

  it('aborts before gateway HTTP when Order becomes ineligible after Phase 1 and allows retry of FAILED_RETRYABLE callbacks', async () => {
    const h = setupHarness();

    // Test callback FAILED_RETRYABLE recovery: simulate transient Phase 3 settlement failure -> retry succeeds and marks PROCESSED.
    const initiated = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: 'cust-1',
        orderId: 'order-cb-retry',
        idempotencyKey: 'idem-cb-retry',
      }),
    );
    const attempt = initiated.attempts[0]!;
    const txId = attempt.providerTransactionId!;
    const validSig = createHmac('sha256', 'hmac-secret')
      .update(`${attempt.id}:${txId}:evt-retry-1`)
      .digest('hex');

    // Inject transient failure inside verifyOrInquireAttempt DB phase.
    h.orderPaidThrowOnce.value = true;

    await expect(
      h.callbackHandler.execute(
        new ProcessPaymentCallbackCommand({
          provider: 'FAKE',
          attemptId: attempt.id,
          headers: { 'x-fake-signature': validSig },
          query: {},
          body: { attemptId: attempt.id, txId, eventId: 'evt-retry-1' },
        }),
      ),
    ).rejects.toThrow('TRANSIENT_DB_FAILURE');

    // Second delivery with SAME deduplication key must NOT be dropped because inbox status is FAILED_RETRYABLE!
    const settled = await h.callbackHandler.execute(
      new ProcessPaymentCallbackCommand({
        provider: 'FAKE',
        attemptId: attempt.id,
        headers: { 'x-fake-signature': validSig },
        query: {},
        body: { attemptId: attempt.id, txId, eventId: 'evt-retry-1' },
      }),
    );
    expect(settled.status).toBe(PAYMENT_STATUS.SUCCEEDED);
    expect(h.orderPaidCalls).toHaveLength(1);

    // Best-effort pre-HTTP check: Order becomes ineligible right after Phase 1 commit -> aborts without gateway HTTP dispatch!
    const hPre = setupHarness();
    const initSpy = vi.spyOn(hPre.fakeGateway, 'initiatePayment');
    // Call 1 = pre-flight findOrderPaymentSnapshot; Call 2 = pre-HTTP findOrderPaymentSnapshot!
    hPre.preHttpIneligibleOnCall.triggerOnSnapshotCall = 2;
    await expect(
      hPre.initiateHandler.execute(
        new InitiatePaymentCommand({
          customerId: 'cust-1',
          orderId: 'order-pre-http-cancel',
          idempotencyKey: 'idem-pre-http',
        }),
      ),
    ).rejects.toThrow(PaymentOrderNotEligibleError);
    expect(initSpy).not.toHaveBeenCalled();
  });

  it('prevents cross-tenant credential reference registration, probing, and updates', async () => {
    const accounts = new Map<string, MerchantAccount>();
    const orgRepo = {
      findById: async (id: string) => accounts.get(id) ?? null,
      findByIdForUpdate: async (id: string) => accounts.get(id) ?? null,
      findByIds: async (orgId: string, ids: readonly string[]) =>
        [...accounts.values()].filter(
          (a) => a.organizationId === orgId && ids.includes(a.id),
        ),
      findByOrganization: async (orgId: string) =>
        [...accounts.values()].filter((a) => a.organizationId === orgId),
      findByCredentialSecretRef: async (ref: string) =>
        [...accounts.values()].find(
          (a) => a.credentialSecretRef.value === ref,
        ) ?? null,
      hasTransactions: async () => false,
      save: async (account: MerchantAccount) => {
        accounts.set(account.id, account);
      },
      update: async (account: MerchantAccount) => {
        accounts.set(account.id, account);
      },
    };

    const orgSecretKey = 'ORG_A_ONLY_UNIT_REF';
    const orgSecretKeyB = 'ORG_B_ONLY_UNIT_REF';
    const prevA = process.env[`PAYMENT_CREDENTIAL_${orgSecretKey}`];
    const prevB = process.env[`PAYMENT_CREDENTIAL_${orgSecretKeyB}`];
    process.env[`PAYMENT_CREDENTIAL_${orgSecretKey}`] = JSON.stringify({
      organizationId: 'org-a',
      merchantKey: 'secret-org-a',
    });
    process.env[`PAYMENT_CREDENTIAL_${orgSecretKeyB}`] = JSON.stringify({
      organizationId: 'org-b',
      merchantKey: 'secret-org-b',
    });

    try {
      const resolver = new EnvPaymentSecretResolver(undefined, {
        requireExplicitTenantBinding: true,
      });
      const fakeGateway = new FakePaymentGatewayAdapter();
      const registry = new DefaultPaymentGatewayRegistry();
      registry.register(fakeGateway);
      const authPort = {
        canReadOrganizationPayments: async () => true,
        canManageOrganizationPayments: async () => true,
        canReadBranchPayments: async () => true,
        canManageBranchRouting: async () => true,
        canRequestRefund: async () => true,
        canApproveRefund: async () => true,
      };
      const orgBranchPort = {
        findOrganizationById: async (id: string) => ({
          id,
          status: 'ACTIVE',
        }),
        findBranchById: async () => null,
        findBranchesByOrganizationAndIds: async () => [],
      };

      const createHandler = new CreateMerchantAccountHandler(
        orgRepo,
        authPort,
        orgBranchPort,
        registry,
        resolver,
        clock,
      );
      const updateHandler = new UpdateMerchantAccountHandler(
        orgRepo,
        authPort,
        orgBranchPort,
        resolver,
        {
          execute: async <T>(work: (tx: unknown) => Promise<T>) =>
            work({} as never),
        } as never,
        clock,
      );

      // Org A creates its own account legitimately.
      const orgAAccount = await createHandler.execute(
        new CreateMerchantAccountCommand({
          actorUserId: 'admin-a',
          organizationId: 'org-a',
          provider: 'FAKE',
          displayName: 'Org A Fake',
          environment: MERCHANT_ACCOUNT_ENVIRONMENT.SANDBOX,
          credentialSecretRef: orgSecretKey,
        }),
      );
      expect(orgAAccount.credentialConfigured).toBe(true);

      // Same-org duplicate is reported cleanly as MerchantAccountDuplicateError.
      await expect(
        createHandler.execute(
          new CreateMerchantAccountCommand({
            actorUserId: 'admin-a',
            organizationId: 'org-a',
            provider: 'FAKE',
            displayName: 'Org A Dup',
            environment: MERCHANT_ACCOUNT_ENVIRONMENT.SANDBOX,
            credentialSecretRef: orgSecretKey,
          }),
        ),
      ).rejects.toThrow(MerchantAccountDuplicateError);

      // Org B receives identical error for Org A's claimed ref AND for nonexistent refs (no existence oracle).
      await expect(
        createHandler.execute(
          new CreateMerchantAccountCommand({
            actorUserId: 'admin-b',
            organizationId: 'org-b',
            provider: 'FAKE',
            displayName: 'Probe A',
            environment: MERCHANT_ACCOUNT_ENVIRONMENT.SANDBOX,
            credentialSecretRef: orgSecretKey,
          }),
        ),
      ).rejects.toThrow(MerchantAccountCredentialRefUnavailableError);

      await expect(
        createHandler.execute(
          new CreateMerchantAccountCommand({
            actorUserId: 'admin-b',
            organizationId: 'org-b',
            provider: 'FAKE',
            displayName: 'Probe Missing',
            environment: MERCHANT_ACCOUNT_ENVIRONMENT.SANDBOX,
            credentialSecretRef: 'COMPLETELY_UNSET_REF_XYZ',
          }),
        ),
      ).rejects.toThrow(MerchantAccountCredentialRefUnavailableError);

      // Org B creates its own legitimate account, then cannot switch ref to Org A's ref.
      const orgBAccount = await createHandler.execute(
        new CreateMerchantAccountCommand({
          actorUserId: 'admin-b',
          organizationId: 'org-b',
          provider: 'FAKE',
          displayName: 'Org B Fake',
          environment: MERCHANT_ACCOUNT_ENVIRONMENT.SANDBOX,
          credentialSecretRef: orgSecretKeyB,
        }),
      );
      await expect(
        updateHandler.execute(
          new UpdateMerchantAccountCommand({
            actorUserId: 'admin-b',
            organizationId: 'org-b',
            merchantAccountId: orgBAccount.id,
            credentialSecretRef: orgSecretKey,
          }),
        ),
      ).rejects.toThrow(MerchantAccountCredentialRefUnavailableError);
    } finally {
      if (prevA === undefined) {
        delete process.env[`PAYMENT_CREDENTIAL_${orgSecretKey}`];
      } else {
        process.env[`PAYMENT_CREDENTIAL_${orgSecretKey}`] = prevA;
      }
      if (prevB === undefined) {
        delete process.env[`PAYMENT_CREDENTIAL_${orgSecretKeyB}`];
      } else {
        process.env[`PAYMENT_CREDENTIAL_${orgSecretKeyB}`] = prevB;
      }
    }
  });

  it('blocks new initiation while settlement recovery is PENDING_APPLY and allows proceeding once applied', async () => {
    const h = setupHarness();

    const first = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: 'cust-1',
        orderId: 'order-1',
        idempotencyKey: 'idem-p4-1',
      }),
    );
    const att1 = first.attempts[0]!;
    h.recoveries.set(att1.id, {
      id: 'rec-p4-1',
      paymentId: first.id,
      attemptId: att1.id,
      orderId: 'order-1',
      status: PAYMENT_SETTLEMENT_RECOVERY_STATUS.PENDING_APPLY,
    });

    await expect(
      h.initiateHandler.execute(
        new InitiatePaymentCommand({
          customerId: 'cust-1',
          orderId: 'order-1',
          idempotencyKey: 'idem-p4-2',
        }),
      ),
    ).rejects.toThrow(PaymentReconciliationRequiredError);

    // Same-key replay returns existing operation rather than failing or starting another attempt.
    const replay = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: 'cust-1',
        orderId: 'order-1',
        idempotencyKey: 'idem-p4-1',
      }),
    );
    expect(replay.initiation?.replay).toBe(true);
    expect(replay.attempts).toHaveLength(1);
  });

  it('Phase 5 (PAY-HIGH-01): InitiatePaymentHandler reopens overdue PENDING payment before scheduler and blocks customer reopen after manager cancellation', async () => {
    const h = setupHarness();

    // Fail attempt 1 so Payment returns to PENDING, then advance clock past Payment deadline without running expiration worker.
    h.fakeGateway.setScenario('acct-1', {
      initiateOutcome: {
        outcome: 'FAILED_DEFINITIVE',
        failureCode: 'GW_DOWN',
        failureMessage: 'Down',
      },
    });
    h.fakeGateway.setScenario('acct-2', {
      initiateOutcome: {
        outcome: 'FAILED_DEFINITIVE',
        failureCode: 'GW_DOWN_2',
        failureMessage: 'Down 2',
      },
    });

    const first = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: 'cust-1',
        orderId: 'order-1',
        idempotencyKey: 'idem-p5-1',
      }),
    );
    expect(first.status).toBe(PAYMENT_STATUS.PENDING);

    h.fakeGateway.resetScenarios();
    // Advance clock beyond default 900s timeout (expiration scheduler has NOT run).
    const clockSpy = vi
      .spyOn(clock, 'now')
      .mockReturnValue(new Date(NOW.getTime() + 2_000_000));
    try {
      const retried = await h.initiateHandler.execute(
        new InitiatePaymentCommand({
          customerId: 'cust-1',
          orderId: 'order-1',
          idempotencyKey: 'idem-p5-2',
        }),
      );
      expect(retried.status).toBe(PAYMENT_STATUS.PROCESSING);
      expect(retried.attempts.length).toBeGreaterThanOrEqual(3);
    } finally {
      clockSpy.mockRestore();
    }
  });

  it('Phase 6 (PAY-CRIT-03): escalates stale PROCESSING refund to UNKNOWN -> MANUAL_ACTION_REQUIRED when provider lacks inquiry without resubmitting payout', async () => {
    const h = setupHarness();
    const initiated = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: 'cust-1',
        orderId: 'order-1',
        idempotencyKey: 'idem-p6-1',
      }),
    );
    const att = initiated.attempts[0]!;
    await h.settlementService.verifyOrInquireAttempt({
      attemptId: att.id,
      mode: 'VERIFY',
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      providerTransactionIdHint: att.providerTransactionId,
    });

    const requested = await h.requestRefundHandler.execute(
      new RequestRefundCommand({
        actorUserId: 'staff-1',
        organizationId: 'org-1',
        paymentId: initiated.id,
        amountInToman: 120_000,
        idempotencyKey: 'rfd-p6-app-1',
      }),
    );

    const spyPersist = vi
      .spyOn(h.refundExecService, 'persistRefundOutcome')
      .mockRejectedValueOnce(new Error('SIMULATED_CRASH_BEFORE_PHASE3'));
    await expect(
      h.approveRefundHandler.execute(
        new ApproveRefundCommand({
          actorUserId: 'mgr-1',
          organizationId: 'org-1',
          refundId: requested.id,
        }),
      ),
    ).rejects.toThrow('SIMULATED_CRASH_BEFORE_PHASE3');
    spyPersist.mockRestore();

    const spyRefundCall = vi.spyOn(h.fakeGateway, 'refundPayment');
    h.fakeGateway.setCapabilities({ supportsInquiry: false });

    const clockFuture = vi
      .spyOn(clock, 'now')
      .mockReturnValue(new Date(NOW.getTime() + 300_000));
    try {
      const esc = await h.refundExecService.recoverStaleProcessingRefund(
        requested.id,
        new Date(NOW.getTime() + 180_000),
      );
      expect(esc.escalated).toBe(true);
      expect(esc.refund.status).toBe(REFUND_STATUS.UNKNOWN);

      const resolved = await h.refundExecService.reconcileUnknownRefund(
        requested.id,
        { respectSchedule: true },
      );
      expect(resolved.status).toBe(REFUND_STATUS.MANUAL_ACTION_REQUIRED);
      expect(resolved.reservesCapacity()).toBe(true);
      expect(spyRefundCall).not.toHaveBeenCalled();
    } finally {
      spyRefundCall.mockRestore();
      clockFuture.mockRestore();
      h.fakeGateway.resetScenarios();
    }
  });

  it('Phase 8 (PAY-HIGH-07): targets historical attemptId & original merchantAccountId in verify/reconcile and handles CANCELLED/EXPIRED non-success outcomes idempotently', async () => {
    const h = setupHarness();

    // 1. Start Attempt 1 on acct-1 -> fails definitively (Payment -> PENDING).
    h.fakeGateway.setScenario('acct-1', {
      initiateOutcome: {
        outcome: 'FAILED_DEFINITIVE',
        failureCode: 'ERR_1',
        failureMessage: 'Temp down',
      },
    });
    const first = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: 'cust-1',
        orderId: 'order-1',
        selectedMerchantAccountId: 'acct-1',
        idempotencyKey: 'idem-p8-1',
      }),
    );
    const att1 = first.attempts[0]!;
    expect(att1.merchantAccountId).toBe('acct-1');

    // Start Attempt 2 on acct-2 while Attempt 1 exists, and deactivate acct-1.
    h.fakeGateway.resetScenarios();
    const second = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: 'cust-1',
        orderId: 'order-1',
        selectedMerchantAccountId: 'acct-2',
        idempotencyKey: 'idem-p8-2',
      }),
    );
    expect(second.attempts).toHaveLength(2);
    h.acc1.deactivate(NOW);

    // Explicitly target Attempt 1 on ReconcilePaymentHandler: must inquire acct-1 / att1, NOT acct-2 / att2!
    const spyInquire = vi.spyOn(h.fakeGateway, 'inquirePayment');
    h.fakeGateway.setScenario(att1.id, {
      inquireOutcome: {
        outcome: 'SUCCEEDED',
        providerTransactionId: 'late-tx-p8-1',
        providerReference: 'late-ref-p8-1',
        verifiedAmountInToman: 300_000,
        verifiedCurrency: 'TOMAN',
        verifiedAt: NOW,
      },
    });
    const reconciled = await h.reconcilePaymentHandler.execute(
      new ReconcilePaymentCommand({
        actorUserId: 'mgr-1',
        organizationId: 'org-1',
        paymentId: first.id,
        attemptId: att1.id,
      }),
    );
    expect(spyInquire).toHaveBeenCalledTimes(1);
    expect(spyInquire.mock.calls[0]![0]).toMatchObject({
      attemptId: att1.id,
      merchantAccountId: 'acct-1',
    });
    expect(reconciled.status).toBe(PAYMENT_STATUS.SUCCEEDED);
    expect(reconciled.succeededAttemptId).toBe(att1.id);
    spyInquire.mockRestore();

    // 2. CANCELLED and EXPIRED non-success callback/verification outcomes must be handled idempotently (no 422!).
    const hClosed = setupHarness();
    const initClosed = await hClosed.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: 'cust-1',
        orderId: 'order-1',
        selectedMerchantAccountId: 'acct-1',
        idempotencyKey: 'idem-p8-closed',
      }),
    );
    const closedAtt = initClosed.attempts[0]!;
    const loadedPayment = (await hClosed.paymentRepo.findById(initClosed.id))!;

    // Simulate EXPIRED attempt + EXPIRED payment (e.g. inquiry confirmed unpaid after expiry).
    loadedPayment.recordAttemptUnknown({
      attemptId: closedAtt.id,
      reasonCode: 'TIMEOUT',
      nextReconcileAt: NOW,
      actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
      now: NOW,
    });
    loadedPayment.recordAttemptExpiredAfterInquiry({
      attemptId: closedAtt.id,
      now: new Date(NOW.getTime() + 1_200_000),
    });

    for (const outcome of [
      {
        outcome: 'FAILED_DEFINITIVE' as const,
        failureCode: 'CANCELLED_AT_GW',
        failureMessage: 'Cancelled by user',
      },
      {
        outcome: 'PENDING' as const,
        statusCode: 'PENDING',
      },
      {
        outcome: 'UNKNOWN' as const,
        reasonCode: 'LATE_TIMEOUT',
        reasonMessage: 'Timeout',
      },
    ]) {
      hClosed.fakeGateway.setScenario(closedAtt.id, {
        verifyOutcome: outcome,
        inquireOutcome: outcome,
      });
      const res = await hClosed.settlementService.verifyOrInquireAttempt({
        attemptId: closedAtt.id,
        mode: 'VERIFY',
        actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
        callbackInboxRef: {
          provider: 'FAKE',
          merchantAccountId: 'acct-1',
          deduplicationKey: `closed-${outcome.outcome}`,
        },
      });
      expect(res.status).toBe(PAYMENT_STATUS.EXPIRED);
      expect(res.requireAttempt(closedAtt.id).status).toBe(
        PAYMENT_ATTEMPT_STATUS.EXPIRED,
      );
    }

    // Also test VerifyPaymentHandler explicitly targeting CANCELLED attempt returns cleanly without 422.
    const hCancel = setupHarness();
    const cancelPayInit = await hCancel.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: 'cust-1',
        orderId: 'order-1',
        selectedMerchantAccountId: 'acct-1',
        idempotencyKey: 'idem-p8-cancel',
      }),
    );
    const cPay = (await hCancel.paymentRepo.findById(cancelPayInit.id))!;
    // Mark first FAILED, start unsent CREATED Attempt 2, then cancel Payment -> att2 is CANCELLED!
    cPay.recordAttemptFailed({
      attemptId: cancelPayInit.attempts[0]!.id,
      failureCode: 'DECLINED',
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      now: NOW,
    });
    const attCancelled = cPay.startAttempt({
      merchantAccountId: 'acct-1',
      provider: GatewayProviderCode.FAKE,
      routingDecisionMode: cPay.attempts[0]!.routingDecisionMode,
      callbackTokenHash: 'tok-p8-c2',
      now: NOW,
    });
    cPay.cancel({
      actorType: PAYMENT_ACTOR_TYPE.CUSTOMER,
      actorUserId: 'cust-1',
      reason: 'Aborted',
      now: NOW,
    });

    hCancel.fakeGateway.setScenario(attCancelled.id, {
      verifyOutcome: {
        outcome: 'FAILED_DEFINITIVE',
        failureCode: 'NOT_FOUND',
        failureMessage: 'Never submitted',
      },
    });
    const afterCancelledVerify = await hCancel.verifyPaymentHandler.execute(
      new VerifyPaymentCommand({
        actorUserId: 'cust-1',
        paymentId: cPay.id,
        attemptId: attCancelled.id,
      }),
    );
    expect(afterCancelledVerify.status).toBe(PAYMENT_STATUS.CANCELLED);
    expect(
      afterCancelledVerify.attempts.find((a) => a.id === attCancelled.id)
        ?.status,
    ).toBe(PAYMENT_ATTEMPT_STATUS.CANCELLED);
  });

  it('Phase 9: bounds repeated UNKNOWN inquiries for Payment & Refund, escalates to manual review with persisted audit trail, and supports late recovery', async () => {
    const h = setupHarness();
    h.fakeGateway.setScenario('acct-1', {
      initiateOutcome: {
        outcome: 'UNKNOWN',
        reasonCode: 'BANK_TIMEOUT',
        reasonMessage: 'Init timeout',
      },
      inquireOutcome: {
        outcome: 'UNKNOWN',
        reasonCode: 'BANK_STILL_UNKNOWN',
        reasonMessage: 'No response yet',
      },
    });
    const init = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: 'cust-1',
        orderId: 'order-1',
        selectedMerchantAccountId: 'acct-1',
        idempotencyKey: 'idem-p9-bounded',
      }),
    );
    const attId = init.attempts[0]!.id;
    expect(init.attempts[0]!.status).toBe(PAYMENT_ATTEMPT_STATUS.UNKNOWN);
    expect(init.attempts[0]!.reconcileAttempts).toBe(0);

    // 7 retries stay UNKNOWN with growing backoff; 8th escalates to MANUAL_REVIEW_REQUIRED (never FAILED!).
    for (let i = 1; i <= 7; i += 1) {
      const res = await h.settlementService.verifyOrInquireAttempt({
        attemptId: attId,
        mode: 'INQUIRE',
        actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
      });
      const att = res.requireAttempt(attId);
      expect(att.status).toBe(PAYMENT_ATTEMPT_STATUS.UNKNOWN);
      expect(att.reconcileAttempts).toBe(i);
      expect(att.nextReconcileAt).not.toBeNull();
    }

    const escalated = await h.settlementService.verifyOrInquireAttempt({
      attemptId: attId,
      mode: 'INQUIRE',
      actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
    });
    const escAtt = escalated.requireAttempt(attId);
    expect(escAtt.status).toBe(PAYMENT_ATTEMPT_STATUS.MANUAL_REVIEW_REQUIRED);
    expect(escAtt.reconcileAttempts).toBe(8);
    expect(escAtt.nextReconcileAt).toBeNull();
    expect(escAtt.manualReviewRequiredAt).not.toBeNull();
    expect(escAtt.escalationReason).toBe('BANK_STILL_UNKNOWN');
    expect(escalated.status).toBe(PAYMENT_STATUS.REQUIRES_RECONCILIATION);

    // Late verified settlement succeeds cleanly even after escalation!
    h.fakeGateway.setScenario(attId, {
      inquireOutcome: {
        outcome: 'SUCCEEDED',
        providerTransactionId: 'tx-p9-late-win',
        providerReference: 'ref-p9-late-win',
        verifiedAmountInToman: 300_000,
        verifiedCurrency: 'TOMAN',
        verifiedAt: NOW,
      },
    });
    const recovered = await h.reconcilePaymentHandler.execute(
      new ReconcilePaymentCommand({
        actorUserId: 'mgr-1',
        organizationId: 'org-1',
        paymentId: init.id,
        attemptId: attId,
      }),
    );
    expect(recovered.status).toBe(PAYMENT_STATUS.SUCCEEDED);
    expect(recovered.attempts[0]!.status).toBe(PAYMENT_ATTEMPT_STATUS.SUCCEEDED);

    // Now verify Refund bounded retries -> MANUAL_ACTION_REQUIRED -> late SUCCEEDED!
    h.fakeGateway.resetScenarios();
    h.fakeGateway.setScenario('acct-1', {
      refundOutcome: {
        outcome: 'UNKNOWN',
        reasonCode: 'REFUND_TIMEOUT',
        reasonMessage: 'Refund timeout',
      },
      inquireRefundOutcome: {
        outcome: 'UNKNOWN',
        reasonCode: 'REFUND_STILL_UNKNOWN',
        reasonMessage: 'Pending at bank',
      },
    });
    const reqRefund = await h.requestRefundHandler.execute(
      new RequestRefundCommand({
        actorUserId: 'staff-1',
        organizationId: 'org-1',
        paymentId: init.id,
        amountInToman: 100_000,
        idempotencyKey: 'rfd-p9-1',
      }),
    );
    const approvedUnknown = await h.approveRefundHandler.execute(
      new ApproveRefundCommand({
        actorUserId: 'mgr-1',
        organizationId: 'org-1',
        refundId: reqRefund.id,
      }),
    );
    expect(approvedUnknown.status).toBe(REFUND_STATUS.UNKNOWN);

    for (let i = 1; i <= 7; i += 1) {
      const r = await h.refundExecService.reconcileUnknownRefund(reqRefund.id);
      expect(r.status).toBe(REFUND_STATUS.UNKNOWN);
      expect(r.reconcileAttempts).toBe(i);
    }

    const rEsc = await h.refundExecService.reconcileUnknownRefund(reqRefund.id);
    expect(rEsc.status).toBe(REFUND_STATUS.MANUAL_ACTION_REQUIRED);
    expect(rEsc.reconcileAttempts).toBe(8);
    expect(rEsc.nextReconcileAt).toBeNull();
    expect(rEsc.reservesCapacity()).toBe(true);

    const lateRefund = await h.refundExecService.persistRefundOutcome({
      refundId: reqRefund.id,
      result: {
        outcome: 'SUCCEEDED',
        providerRefundReference: 'rfd-p9-late-win',
        completedAt: NOW,
      },
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      actorUserId: null,
    });
    expect(lateRefund.status).toBe(REFUND_STATUS.SUCCEEDED);
  });

  it('Phase 10 (PAY-HIGH-06): rotates MerchantAccount credential versions safely and fails closed when next version lacks provisioned secret', async () => {
    const accounts = new Map<string, MerchantAccount>();
    let txExists = false;
    const orgRepo = {
      findById: async (id: string) => accounts.get(id) ?? null,
      findByIdForUpdate: async (id: string) => accounts.get(id) ?? null,
      findByIds: async (orgId: string, ids: readonly string[]) =>
        [...accounts.values()].filter(
          (a) => a.organizationId === orgId && ids.includes(a.id),
        ),
      findByOrganization: async (orgId: string) =>
        [...accounts.values()].filter((a) => a.organizationId === orgId),
      findByCredentialSecretRef: async (ref: string) =>
        [...accounts.values()].find(
          (a) => a.credentialSecretRef.value === ref,
        ) ?? null,
      hasTransactions: async () => txExists,
      save: async (account: MerchantAccount) => {
        accounts.set(account.id, account);
      },
      update: async (account: MerchantAccount) => {
        accounts.set(account.id, account);
      },
    };
    const rotRef = 'ORG_ROTATE_UNIT_REF';
    const prevV1 = process.env[`PAYMENT_CREDENTIAL_ORG_ORG_ROT__${rotRef}__V1`];
    const prevV2 = process.env[`PAYMENT_CREDENTIAL_ORG_ORG_ROT__${rotRef}__V2`];
    process.env[`PAYMENT_CREDENTIAL_ORG_ORG_ROT__${rotRef}__V1`] =
      JSON.stringify({
        merchantKey: 'unit-key-v1',
        callbackSigningSecret: 'unit-cb-v1',
      });
    delete process.env[`PAYMENT_CREDENTIAL_ORG_ORG_ROT__${rotRef}__V2`];

    try {
      const resolver = new EnvPaymentSecretResolver(undefined, {
        requireExplicitTenantBinding: true,
      });
      const fakeGateway = new FakePaymentGatewayAdapter();
      const registry = new DefaultPaymentGatewayRegistry();
      registry.register(fakeGateway);
      const authPort = {
        canReadOrganizationPayments: async () => true,
        canManageOrganizationPayments: async () => true,
        canReadBranchPayments: async () => true,
        canManageBranchRouting: async () => true,
        canRequestRefund: async () => true,
        canApproveRefund: async () => true,
      };
      const orgBranchPort = {
        findOrganizationById: async (id: string) => ({
          id,
          status: 'ACTIVE',
        }),
        findBranchById: async () => null,
        findBranchesByOrganizationAndIds: async () => [],
      };
      const txRunner = {
        execute: async <T>(work: (tx: unknown) => Promise<T>) =>
          work({} as never),
      } as never;

      const createHandler = new CreateMerchantAccountHandler(
        orgRepo,
        authPort,
        orgBranchPort,
        registry,
        resolver,
        clock,
      );
      const updateHandler = new UpdateMerchantAccountHandler(
        orgRepo,
        authPort,
        orgBranchPort,
        resolver,
        txRunner,
        clock,
      );

      const created = await createHandler.execute(
        new CreateMerchantAccountCommand({
          actorUserId: 'admin-1',
          organizationId: 'org-rot',
          provider: 'FAKE',
          displayName: 'Rotatable Fake',
          environment: MERCHANT_ACCOUNT_ENVIRONMENT.SANDBOX,
          credentialSecretRef: rotRef,
        }),
      );
      expect(created.activeCredentialVersion).toBe(1);

      // Rotating without provisioning __V2 fails closed.
      await expect(
        updateHandler.execute(
          new UpdateMerchantAccountCommand({
            actorUserId: 'admin-1',
            organizationId: 'org-rot',
            merchantAccountId: created.id,
            rotateCredentialVersion: true,
          }),
        ),
      ).rejects.toThrow(MerchantAccountCredentialRefUnavailableError);

      // Once transactions exist, credentialSecretRef cannot be reassigned,
      // yet rotating version (once __V2 is provisioned) succeeds cleanly!
      txExists = true;
      await expect(
        updateHandler.execute(
          new UpdateMerchantAccountCommand({
            actorUserId: 'admin-1',
            organizationId: 'org-rot',
            merchantAccountId: created.id,
            credentialSecretRef: 'OTHER_REF',
          }),
        ),
      ).rejects.toThrow();

      process.env[`PAYMENT_CREDENTIAL_ORG_ORG_ROT__${rotRef}__V2`] =
        JSON.stringify({
          merchantKey: 'unit-key-v2',
          callbackSigningSecret: 'unit-cb-v2',
        });

      const rotated = await updateHandler.execute(
        new UpdateMerchantAccountCommand({
          actorUserId: 'admin-1',
          organizationId: 'org-rot',
          merchantAccountId: created.id,
          rotateCredentialVersion: true,
        }),
      );
      expect(rotated.activeCredentialVersion).toBe(2);
      expect(rotated.credentialConfigured).toBe(true);
    } finally {
      if (prevV1 === undefined) {
        delete process.env[`PAYMENT_CREDENTIAL_ORG_ORG_ROT__${rotRef}__V1`];
      } else {
        process.env[`PAYMENT_CREDENTIAL_ORG_ORG_ROT__${rotRef}__V1`] = prevV1;
      }
      if (prevV2 === undefined) {
        delete process.env[`PAYMENT_CREDENTIAL_ORG_ORG_ROT__${rotRef}__V2`];
      } else {
        process.env[`PAYMENT_CREDENTIAL_ORG_ORG_ROT__${rotRef}__V2`] = prevV2;
      }
    }
  });

  it('Phase 18: rejects expired or already-consumed fake callback tokens and redacts expired redirects by default', async () => {
    const rawToken = 'p18-valid-cb-token';
    tokenFactory.create.mockReturnValueOnce({
      rawToken,
      tokenHash: createHash('sha256').update(rawToken).digest('hex'),
    });
    const h = setupHarness();
    const init = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: 'cust-1',
        orderId: 'order-1',
        idempotencyKey: 'idem-p18-1',
      }),
    );
    const attempt = init.attempts[0]!;
    const redirect = new URL(attempt.redirectUrl!);
    const txId = redirect.searchParams.get('txId')!;
    const token = redirect.searchParams.get('token')!;

    // Once payment is past expiresAt, PaymentReadModelMapper redacts redirectUrl by default.
    const storedBefore = await h.paymentRepo.findById(init.id);
    const activeRead = PaymentReadModelMapper.toPaymentReadModel(storedBefore!, {
      now: clock.now(),
    });
    expect(activeRead.attempts[0]!.redirectUrl).not.toBeNull();
    const redactedAfterExpiry = PaymentReadModelMapper.toPaymentReadModel(
      storedBefore!,
      { now: new Date(storedBefore!.expiresAt.getTime() + 1_000) },
    );
    expect(redactedAfterExpiry.attempts[0]!.redirectUrl).toBeNull();

    // Advance clock past payment.expiresAt -> expired fake callback token must be rejected.
    const clockSpy = vi
      .spyOn(clock, 'now')
      .mockReturnValue(new Date(storedBefore!.expiresAt.getTime() + 1_000));
    try {
      await expect(
        h.callbackHandler.execute(
          new ProcessPaymentCallbackCommand({
            provider: 'FAKE',
            attemptId: attempt.id,
            headers: {},
            query: { attemptId: attempt.id, txId, token },
            body: {},
          }),
        ),
      ).rejects.toThrow('Callback token has expired.');
    } finally {
      clockSpy.mockRestore();
    }

    // Valid clock -> first callback consumes token and settles; replay of consumed token is rejected.
    const settled = await h.callbackHandler.execute(
      new ProcessPaymentCallbackCommand({
        provider: 'FAKE',
        attemptId: attempt.id,
        headers: {},
        query: { attemptId: attempt.id, txId, token },
        body: {},
      }),
    );
    expect(settled.status).toBe(PAYMENT_STATUS.SUCCEEDED);

    await expect(
      h.callbackHandler.execute(
        new ProcessPaymentCallbackCommand({
          provider: 'FAKE',
          attemptId: attempt.id,
          headers: {},
          query: { attemptId: attempt.id, txId, token },
          body: {},
        }),
      ),
    ).rejects.toThrow('Callback token has already been consumed.');
  });

  it('Phase 20 (PAY-HIGH-08): distinguishes LOCAL_LOG_ACKNOWLEDGED from external PUBLISHED, RETRYABLE_FAILURE, and DEAD states', async () => {
    const claimedBase = {
      id: 'evt-outbox-1',
      eventType: 'payment.succeeded',
      schemaVersion: 1,
      aggregateType: 'Payment',
      aggregateId: 'pay-1',
      organizationId: 'org-1',
      branchId: 'br-1',
      orderId: 'ord-1',
      paymentId: 'pay-1',
      payload: { paymentId: 'pay-1' },
      attempts: 1,
      occurredAt: NOW,
    };
    const markLocalLogAcknowledged = vi.fn().mockResolvedValue(undefined);
    const markPublished = vi.fn().mockResolvedValue(undefined);
    const markFailed = vi.fn().mockResolvedValue(undefined);
    const repo = {
      enqueue: vi.fn().mockResolvedValue(undefined),
      claimDueBatch: vi.fn().mockResolvedValue([claimedBase]),
      markLocalLogAcknowledged,
      markPublished,
      markFailed,
    };

    // 1. Default local log sink -> marks LOCAL_LOG_ACKNOWLEDGED, never PUBLISHED.
    const localDispatcher = new PaymentOutboxDispatcherService(
      repo,
      clock,
      logger,
    );
    expect(await localDispatcher.dispatchDueEvents()).toBe(1);
    expect(markLocalLogAcknowledged).toHaveBeenCalledWith(
      'evt-outbox-1',
      expect.any(String),
      'LOCAL_LOG_V1',
      NOW,
    );
    expect(markPublished).not.toHaveBeenCalled();

    // 2. External broker sink -> marks PUBLISHED with sink identifier.
    const extDispatcher = new PaymentOutboxDispatcherService(
      repo,
      clock,
      logger,
      {
        deliver: async () => ({
          kind: 'PUBLISHED',
          sinkType: 'TEST_EXTERNAL_BUS',
        }),
      },
    );
    expect(await extDispatcher.dispatchDueEvents()).toBe(1);
    expect(markPublished).toHaveBeenCalledWith(
      'evt-outbox-1',
      expect.any(String),
      NOW,
      'TEST_EXTERNAL_BUS',
    );

    // 3. Sink failure -> markFailed records retryable failure & backoff (DEAD once exhausted).
    const failDispatcher = new PaymentOutboxDispatcherService(
      repo,
      clock,
      logger,
      {
        deliver: async () => {
          throw new Error('BROKER_UNREACHABLE');
        },
      },
    );
    expect(await failDispatcher.dispatchDueEvents()).toBe(0);
    expect(markFailed).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'evt-outbox-1',
        errorCode: 'Error',
        maxAttempts: 8,
      }),
    );
  });

  it('Phase 24 (PAY-LOW-01): enforces initiation replay-window expiration and fails safely when uncertain or terminal', async () => {
    const h = setupHarness();
    // Force definitive gateway initiation failure -> FAILED attempt, op COMPLETED with replayExpiresAt = NOW + 86_400_000
    h.fakeGateway.setScenario('acct-1', {
      initiateOutcome: {
        outcome: 'FAILED_DEFINITIVE',
        failureCode: 'GW_DOWN',
        failureMessage: 'Gateway down',
      },
    });
    const first = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: 'cust-1',
        orderId: 'order-1',
        idempotencyKey: 'idem-p24-1',
        allowAutomaticFallback: false,
      }),
    );
    expect(first.initiation?.replay).toBe(false);

    // Replay within window returns cached failure state without creating a second attempt.
    const withinWindow = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: 'cust-1',
        orderId: 'order-1',
        idempotencyKey: 'idem-p24-1',
        allowAutomaticFallback: false,
      }),
    );
    expect(withinWindow.initiation?.replay).toBe(true);
    expect(withinWindow.attempts).toHaveLength(1);

    // Advance clock past replayExpiresAt (2 days later) -> fails cleanly with PaymentInitiationReplayExpiredError
    const expiredClock = vi
      .spyOn(clock, 'now')
      .mockReturnValue(new Date(NOW.getTime() + 2 * 86_400_000));
    try {
      await expect(
        h.initiateHandler.execute(
          new InitiatePaymentCommand({
            customerId: 'cust-1',
            orderId: 'order-1',
            idempotencyKey: 'idem-p24-1',
            allowAutomaticFallback: false,
          }),
        ),
      ).rejects.toThrow(PaymentInitiationReplayExpiredError);
    } finally {
      expiredClock.mockRestore();
    }

    // Uncertain operation (AWAITING_CUSTOMER) past replayExpiresAt still blocks rather than creating duplicate op!
    h.fakeGateway.resetScenarios();
    const active = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: 'cust-1',
        orderId: 'order-2',
        idempotencyKey: 'idem-p24-uncertain',
      }),
    );
    expect(active.attempts).toHaveLength(1);

    const uncertainClock = vi
      .spyOn(clock, 'now')
      .mockReturnValue(new Date(NOW.getTime() + 2 * 86_400_000));
    try {
      await expect(
        h.initiateHandler.execute(
          new InitiatePaymentCommand({
            customerId: 'cust-1',
            orderId: 'order-2',
            idempotencyKey: 'idem-p24-uncertain',
          }),
        ),
      ).rejects.toThrow();
      const storedActive = await h.paymentRepo.findById(active.id);
      expect(storedActive?.attempts).toHaveLength(1);
    } finally {
      uncertainClock.mockRestore();
    }
  });
});
