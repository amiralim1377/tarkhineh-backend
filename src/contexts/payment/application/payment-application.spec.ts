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
  PaymentReconciliationRequiredError,
} from './errors/payment-application.errors.js';
import { PaymentRoutingService } from './services/payment-routing.service.js';
import { PaymentSettlementService } from './services/payment-settlement.service.js';
import { PaymentRefundExecutionService } from './services/payment-refund-execution.service.js';
import { MerchantAccount } from '../domain/entities/merchant-account.entity.js';
import { PaymentRoutingPolicy } from '../domain/entities/payment-routing-policy.entity.js';
import type { Payment } from '../domain/entities/payment.entity.js';
import type { Refund } from '../domain/entities/refund.entity.js';
import {
  MERCHANT_ACCOUNT_ENVIRONMENT,
  PAYMENT_STATUS,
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
    tokenHash: 'e9081b74d9d50e0e0d4131c6c67db8bc0116c2c38f8cc6e7c6a9e771dc44601b',
  })),
  hash: vi.fn().mockReturnValue('e9081b74d9d50e0e0d4131c6c67db8bc0116c2c38f8cc6e7c6a9e771dc44601b'),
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
    const inboxKeys = new Set<string>();
    const outboxEvents: unknown[] = [];
    const orderPaidCalls: unknown[] = [];
    const orderRefundCalls: unknown[] = [];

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
          (p) => p.organizationId === orgId && p.idempotencyKey.value === key,
        ) ?? null,
      findUnknownAttemptCandidates: async () => [],
      findStaleInFlightAttemptCandidates: async () => [],
      findExpiredPendingPaymentIds: async () => [],
      listPage: async () => ({ items: [...payments.values()], totalItems: payments.size }),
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
      findBySource: async () => null,
      findByPaymentId: async (paymentId: string) =>
        [...refunds.values()].filter((r) => r.paymentId === paymentId),
      sumCapacityReservingAmountForPayment: async (paymentId: string) =>
        [...refunds.values()]
          .filter((r) => r.paymentId === paymentId && r.reservesCapacity())
          .reduce((acc, r) => acc + r.amount.toBigInt(), 0n),
      findUnknownRefundIdsDueForReconciliation: async () => [],
      listPage: async () => ({ items: [...refunds.values()], totalItems: refunds.size }),
      save: async (r: Refund) => {
        refunds.set(r.id, r);
      },
      update: async (r: Refund) => {
        refunds.set(r.id, r);
      },
    };

    const accountRepo = {
      findById: async (id: string) => [acc1, acc2].find((a) => a.id === id) ?? null,
      findByIds: async (_orgId: string, ids: readonly string[]) =>
        [acc1, acc2].filter((a) => ids.includes(a.id)),
      findByOrganization: async () => [acc1, acc2],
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
        if (inboxKeys.has(input.deduplicationKey)) {
          return { isDuplicate: true };
        }
        inboxKeys.add(input.deduplicationKey);
        return { isDuplicate: false };
      },
    };
    const orderPort = {
      findOrderPaymentSnapshot: async (orderId: string) => ({
        orderId,
        orderNumber: 'ORD-1',
        organizationId: 'org-1',
        branchId: 'branch-1',
        customerId: 'cust-1',
        pricingQuoteId: 'quote-1',
        orderStatus: 'PENDING' as const,
        paymentStatus: 'UNPAID' as const,
        orderPayableAmountInToman: 300_000,
        gatewayFeeAmountInToman: 0,
        payableAmountInToman: 300_000,
        currency: 'TOMAN' as const,
        paymentEligible: true,
        orderVersion: 1,
      }),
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
      paymentRepo,
      accountRepo,
      healthRepo,
      outboxRepo,
      orderPort,
      registry,
      secretResolver,
      configPort,
      txRunner,
      clock,
      logger,
    );
    const refundExecService = new PaymentRefundExecutionService(
      refundRepo,
      paymentRepo,
      accountRepo,
      outboxRepo,
      orderPort,
      registry,
      secretResolver,
      txRunner,
      clock,
      logger,
    );

    return {
      fakeGateway,
      authPort,
      outboxEvents,
      orderPaidCalls,
      orderRefundCalls,
      initiateHandler: new InitiatePaymentHandler(
        paymentRepo,
        orderPort,
        outboxRepo,
        registry,
        secretResolver,
        configPort,
        tokenFactory,
        txRunner,
        clock,
        logger,
        routingService,
        settlementService,
      ),
      callbackHandler: new ProcessPaymentCallbackHandler(
        paymentRepo,
        accountRepo,
        inboxRepo,
        registry,
        secretResolver,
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
});
