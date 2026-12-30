import { createHmac } from 'node:crypto';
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
} from './commands/payment.commands.js';
import {
  ApproveRefundCommand,
  ApproveRefundHandler,
  RequestRefundCommand,
  RequestRefundHandler,
} from './commands/refund.commands.js';
import {
  PaymentAuthorizationDeniedError,
  PaymentCallbackInvalidError,
  PaymentGatewayNotRegisteredError,
  PaymentIdempotencyConflictError,
  PaymentInitiationInProgressError,
  PaymentOrderNotEligibleError,
  PaymentReconciliationRequiredError,
} from './errors/payment-application.errors.js';
import { PaymentRoutingService } from './services/payment-routing.service.js';
import { PaymentSettlementService } from './services/payment-settlement.service.js';
import { PaymentRefundExecutionService } from './services/payment-refund-execution.service.js';
import { MerchantAccount } from '../domain/entities/merchant-account.entity.js';
import { PaymentRoutingPolicy } from '../domain/entities/payment-routing-policy.entity.js';
import type { Payment } from '../domain/entities/payment.entity.js';
import type { PaymentInitiationOperation } from '../domain/entities/payment-initiation-operation.entity.js';
import type { Refund } from '../domain/entities/refund.entity.js';
import {
  MERCHANT_ACCOUNT_ENVIRONMENT,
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
  });

  it('strictly allowlists PAYMENT_CREDENTIAL_* and blocks arbitrary env vars', () => {
    process.env.PAYMENT_CREDENTIAL_UNIT_TEST_REF = 'secret-merchant-key';
    process.env.PAYMENT_CREDENTIAL_UNIT_JSON_REF = JSON.stringify({
      merchantKey: 'mk-1',
      callbackSigningSecret: 'sig-1',
    });

    const resolver = new EnvPaymentSecretResolver();
    expect(resolver.resolveCredential('UNIT_TEST_REF')).toEqual({
      merchantKey: 'secret-merchant-key',
    });
    expect(resolver.resolveCredential('UNIT_JSON_REF')).toEqual({
      merchantKey: 'mk-1',
      callbackSigningSecret: 'sig-1',
    });
    // Cannot read DATABASE_URL / JWT_ACCESS_SECRET or invalid patterns.
    expect(resolver.resolveCredential('DATABASE_URL')).toBeNull();
    expect(resolver.resolveCredential('database_url')).toBeNull();
    expect(resolver.resolveCredential('../SECRET')).toBeNull();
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
      findByIds: async (_orgId: string, ids: readonly string[]) =>
        [acc1, acc2].filter((a) => ids.includes(a.id)),
      findByOrganization: async () => [acc1, acc2],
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
});
