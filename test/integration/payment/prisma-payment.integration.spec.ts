import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DuplicateMerchantAccountError } from '../../../src/contexts/payment/application/ports/merchant-and-routing.repository.port.js';
import {
  DuplicateActivePaymentAttemptError,
  DuplicateActivePaymentOrderError,
  DuplicateProviderTransactionError,
} from '../../../src/contexts/payment/application/ports/payment.repository.port.js';
import { PaymentBranchRejectionService } from '../../../src/contexts/payment/application/services/payment-branch-rejection.service.js';
import { PaymentExpirationService } from '../../../src/contexts/payment/application/services/payment-expiration.service.js';
import { PaymentOutboxDispatcherService } from '../../../src/contexts/payment/application/services/payment-outbox-dispatcher.service.js';
import { PaymentReconciliationService } from '../../../src/contexts/payment/application/services/payment-reconciliation.service.js';
import { PaymentRefundExecutionService } from '../../../src/contexts/payment/application/services/payment-refund-execution.service.js';
import { PaymentSettlementService } from '../../../src/contexts/payment/application/services/payment-settlement.service.js';
import { MerchantAccount } from '../../../src/contexts/payment/domain/entities/merchant-account.entity.js';
import { Payment } from '../../../src/contexts/payment/domain/entities/payment.entity.js';
import {
  MERCHANT_ACCOUNT_ENVIRONMENT,
  PAYMENT_ACTOR_TYPE,
  PAYMENT_STATUS,
  REFUND_STATUS,
  ROUTING_DECISION_MODE,
} from '../../../src/contexts/payment/domain/types/payment.types.js';
import { CredentialSecretRef } from '../../../src/contexts/payment/domain/value-objects/credential-secret-ref.vo.js';
import { GatewayProviderCode } from '../../../src/contexts/payment/domain/value-objects/gateway-provider-code.vo.js';
import { IdempotencyKey } from '../../../src/contexts/payment/domain/value-objects/idempotency-key.vo.js';
import { PaymentMoney } from '../../../src/contexts/payment/domain/value-objects/payment-money.vo.js';
import { ProviderTransactionRef } from '../../../src/contexts/payment/domain/value-objects/provider-transaction-ref.vo.js';
import { FakePaymentGatewayAdapter } from '../../../src/contexts/payment/infrastructure/gateways/fake-payment-gateway.adapter.js';
import { DefaultPaymentGatewayRegistry } from '../../../src/contexts/payment/infrastructure/gateways/payment-gateway.registry.js';
import {
  PrismaMerchantAccountRepository,
  PrismaPaymentRoutingPolicyRepository,
} from '../../../src/contexts/payment/infrastructure/persistence/prisma-merchant-and-routing.repository.js';
import {
  PrismaGatewayHealthRepository,
  PrismaPaymentCallbackInboxRepository,
  PrismaPaymentInitiationOperationRepository,
  PrismaPaymentOutboxRepository,
  PrismaPaymentSettlementRecoveryRepository,
} from '../../../src/contexts/payment/infrastructure/persistence/prisma-payment-supporting.repositories.js';
import { PrismaPaymentRepository } from '../../../src/contexts/payment/infrastructure/persistence/prisma-payment.repository.js';
import { PrismaRefundRepository } from '../../../src/contexts/payment/infrastructure/persistence/prisma-refund.repository.js';
import { PrismaOrderPaymentContractService } from '../../../src/contexts/order/infrastructure/payment/prisma-order-payment.contract-service.js';
import type { PrismaClient } from '../../../src/generated/prisma/client.js';
import type { PrismaService } from '../../../src/prisma/prisma.service.js';
import { PrismaTransactionRunner } from '../../../src/prisma/transaction/prisma-transaction-runner.js';
import { UniqueId } from '../../../src/shared/domain/value-objects/unique-id.vo.js';
import { registerIntegrationTestInfrastructure } from '../infrastructure/testing/integration-test-infrastructure.js';

const infrastructure = registerIntegrationTestInfrastructure();

async function seedOrderRow(
  prisma: PrismaClient,
  input: {
    orderId: string;
    orgId: string;
    branchId: string;
    customerId: string;
    amountInToman: bigint;
  },
) {
  await prisma.order.create({
    data: {
      id: input.orderId,
      orderNumber: `ORD-${input.orderId.slice(0, 8)}`,
      organizationId: input.orgId,
      branchId: input.branchId,
      branchNameFa: 'شعبه تست',
      customerId: input.customerId,
      placedByUserId: input.customerId,
      pricingQuoteId: `quote-${input.orderId}`,
      isPolicyConfigured: false,
      status: 'PENDING',
      paymentStatus: 'UNPAID',
      fulfillmentType: 'PICKUP',
      currency: 'TOMAN',
      itemsSubtotalInToman: input.amountInToman,
      lineDiscountsTotalInToman: 0n,
      orderDiscountsTotalInToman: 0n,
      discountsTotalInToman: 0n,
      discountedItemsSubtotalInToman: input.amountInToman,
      chargesTotalInToman: 0n,
      taxRateBps: 0,
      taxCalculationBasis: 'ITEMS_SUBTOTAL',
      roundingMode: 'HALF_UP',
      taxableAmountInToman: input.amountInToman,
      taxAmountInToman: 0n,
      finalTotalInToman: input.amountInToman,
      itemsCount: 1,
      totalQuantity: 1,
      placedAt: new Date('2026-12-30T09:00:00.000Z'),
    },
  });
}

describe('Payment Persistence & Financial Concurrency (Integration)', () => {
  let prisma: PrismaService;
  let paymentRepo: PrismaPaymentRepository;
  let accountRepo: PrismaMerchantAccountRepository;
  let refundRepo: PrismaRefundRepository;
  let outboxRepo: PrismaPaymentOutboxRepository;
  let inboxRepo: PrismaPaymentCallbackInboxRepository;
  let initiationOpRepo: PrismaPaymentInitiationOperationRepository;
  let settlementRecoveryRepo: PrismaPaymentSettlementRecoveryRepository;
  let healthRepo: PrismaGatewayHealthRepository;
  let txRunner: PrismaTransactionRunner;
  let orderContract: PrismaOrderPaymentContractService;
  let fakeGateway: FakePaymentGatewayAdapter;
  let registry: DefaultPaymentGatewayRegistry;

  const logger = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };

  beforeEach(() => {
    prisma = infrastructure.database.client as unknown as PrismaService;
    paymentRepo = new PrismaPaymentRepository(prisma);
    accountRepo = new PrismaMerchantAccountRepository(prisma);
    new PrismaPaymentRoutingPolicyRepository(prisma);
    refundRepo = new PrismaRefundRepository(prisma);
    outboxRepo = new PrismaPaymentOutboxRepository(prisma);
    inboxRepo = new PrismaPaymentCallbackInboxRepository(prisma);
    initiationOpRepo = new PrismaPaymentInitiationOperationRepository(prisma);
    settlementRecoveryRepo = new PrismaPaymentSettlementRecoveryRepository(
      prisma,
    );
    healthRepo = new PrismaGatewayHealthRepository(prisma);
    txRunner = new PrismaTransactionRunner(prisma);
    orderContract = new PrismaOrderPaymentContractService(prisma);
    fakeGateway = new FakePaymentGatewayAdapter();
    registry = new DefaultPaymentGatewayRegistry();
    registry.register(fakeGateway);
  });

  async function seedAccount(orgId: string, refSuffix: string) {
    const account = MerchantAccount.create({
      id: new UniqueId(randomUUID()),
      organizationId: orgId,
      provider: GatewayProviderCode.FAKE,
      displayName: `Account ${refSuffix}`,
      environment: MERCHANT_ACCOUNT_ENVIRONMENT.SANDBOX,
      credentialSecretRef: CredentialSecretRef.create(`REF_${refSuffix}`),
      now: new Date('2026-12-30T10:00:00.000Z'),
    });
    await accountRepo.save(account);
    return account;
  }

  it('enforces partial unique indexes preventing duplicate active payments, attempts, and provider tx IDs', async () => {
    const orgId = randomUUID();
    const branchId = randomUUID();
    const orderId = randomUUID();
    const account = await seedAccount(orgId, 'IDX_TEST');
    infrastructure.cleanup.add(async () => {
      await prisma.paymentCallbackInbox.deleteMany({
        where: { merchantAccountId: account.id },
      });
      await prisma.paymentAttempt.deleteMany({
        where: { payment: { organizationId: orgId } },
      });
      await prisma.paymentStatusHistory.deleteMany({
        where: { payment: { organizationId: orgId } },
      });
      await prisma.paymentInitiationOperation.deleteMany({
        where: { organizationId: orgId },
      });
      await prisma.payment.deleteMany({ where: { organizationId: orgId } });
      await prisma.merchantAccount.deleteMany({
        where: { organizationId: orgId },
      });
    });
    const now = new Date('2026-12-30T10:00:00.000Z');

    const p1 = Payment.create({
      organizationId: orgId,
      branchId,
      orderId,
      customerId: 'cust-1',
      pricingQuoteId: `quote-${orderId}`,
      orderPayableAmount: PaymentMoney.fromPositiveToman(120_000),
      idempotencyKey: IdempotencyKey.create('idem-1'),
      requestFingerprint: 'fp-1',
      expiresAt: new Date(now.getTime() + 900_000),
      now,
    });
    const att1 = p1.startAttempt({
      merchantAccountId: account.id,
      provider: GatewayProviderCode.FAKE,
      routingDecisionMode: ROUTING_DECISION_MODE.AUTOMATIC,
      callbackTokenHash: 'tok-hash-1',
      now,
    });
    p1.markAttemptInitiationPending(att1.id, now);
    p1.markAttemptAwaitingCustomer({
      attemptId: att1.id,
      providerTransactionId: 'shared-tx-1',
      redirectUrl: 'https://fake.local/1',
      now,
    });
    await paymentRepo.save(p1);

    // Second active Payment for the SAME orderId must fail with DuplicateActivePaymentOrderError.
    const p2 = Payment.create({
      organizationId: orgId,
      branchId,
      orderId,
      customerId: 'cust-1',
      pricingQuoteId: `quote-${orderId}`,
      orderPayableAmount: PaymentMoney.fromPositiveToman(120_000),
      idempotencyKey: IdempotencyKey.create('idem-2'),
      requestFingerprint: 'fp-2',
      expiresAt: new Date(now.getTime() + 900_000),
      now,
    });
    await expect(paymentRepo.save(p2)).rejects.toThrow(
      DuplicateActivePaymentOrderError,
    );

    // Duplicate callback inbox record is detected.
    const firstInbox = await inboxRepo.tryRecord({
      provider: 'FAKE',
      merchantAccountId: account.id,
      paymentAttemptId: att1.id,
      deduplicationKey: 'evt-dup',
      eventKind: 'WEBHOOK',
      now,
    });
    const secondInbox = await inboxRepo.tryRecord({
      provider: 'FAKE',
      merchantAccountId: account.id,
      paymentAttemptId: att1.id,
      deduplicationKey: 'evt-dup',
      eventKind: 'WEBHOOK',
      now,
    });
    expect(firstInbox.isDuplicate).toBe(false);
    expect(secondInbox.isDuplicate).toBe(true);

    // Direct duplicate active attempt insert blocked by partial unique index.
    await expect(
      prisma.paymentAttempt.create({
        data: {
          id: randomUUID(),
          paymentId: p1.id,
          merchantAccountId: account.id,
          provider: 'FAKE',
          attemptNumber: 2,
          status: 'CREATED',
          currency: 'TOMAN',
          amountInToman: 120_000n,
          routingDecisionMode: 'AUTOMATIC',
          callbackTokenHash: 'tok-hash-2',
        },
      }),
    ).rejects.toThrow();

    // Direct duplicate providerTransactionId on another order blocked by partial unique index.
    const order2 = randomUUID();
    const p3 = Payment.create({
      organizationId: orgId,
      branchId,
      orderId: order2,
      customerId: 'cust-2',
      pricingQuoteId: `quote-${order2}`,
      orderPayableAmount: PaymentMoney.fromPositiveToman(120_000),
      idempotencyKey: IdempotencyKey.create('idem-3'),
      requestFingerprint: 'fp-3',
      expiresAt: new Date(now.getTime() + 900_000),
      now,
    });
    const att3 = p3.startAttempt({
      merchantAccountId: account.id,
      provider: GatewayProviderCode.FAKE,
      routingDecisionMode: ROUTING_DECISION_MODE.AUTOMATIC,
      callbackTokenHash: 'tok-hash-3',
      now,
    });
    p3.markAttemptInitiationPending(att3.id, now);
    p3.markAttemptAwaitingCustomer({
      attemptId: att3.id,
      providerTransactionId: 'shared-tx-1',
      redirectUrl: 'https://fake.local/3',
      now,
    });
    await expect(paymentRepo.save(p3)).rejects.toThrow(
      DuplicateProviderTransactionError,
    );

    // Keep unused import sanity check
    expect(DuplicateActivePaymentAttemptError).toBeDefined();
  });

  it('reconciles UNKNOWN attempt to SUCCEEDED, syncs Order, refuses to expire UNKNOWN, dispatches outbox, and creates idempotent Branch-rejection Refund', async () => {
    const orgId = randomUUID();
    const branchId = randomUUID();
    const orderId = randomUUID();
    const now = new Date('2026-12-30T10:00:00.000Z');
    const account = await seedAccount(orgId, 'RECON_TEST');
    infrastructure.cleanup.add(async () => {
      await prisma.refundStatusHistory.deleteMany({
        where: { refund: { organizationId: orgId } },
      });
      await prisma.refund.deleteMany({ where: { organizationId: orgId } });
      await prisma.paymentAttempt.deleteMany({
        where: { payment: { organizationId: orgId } },
      });
      await prisma.paymentStatusHistory.deleteMany({
        where: { payment: { organizationId: orgId } },
      });
      await prisma.paymentOutboxEvent.deleteMany({
        where: { organizationId: orgId },
      });
      await prisma.payment.deleteMany({ where: { organizationId: orgId } });
      await prisma.order.deleteMany({ where: { id: orderId } });
      await prisma.merchantAccount.deleteMany({
        where: { organizationId: orgId },
      });
    });
    await seedOrderRow(prisma, {
      orderId,
      orgId,
      branchId,
      customerId: 'cust-1',
      amountInToman: 200_000n,
    });

    const p = Payment.create({
      organizationId: orgId,
      branchId,
      orderId,
      customerId: 'cust-1',
      pricingQuoteId: `quote-${orderId}`,
      orderPayableAmount: PaymentMoney.fromPositiveToman(200_000),
      idempotencyKey: IdempotencyKey.create('idem-recon'),
      requestFingerprint: 'fp-recon',
      expiresAt: new Date(now.getTime() + 60_000),
      now,
    });
    const att = p.startAttempt({
      merchantAccountId: account.id,
      provider: GatewayProviderCode.FAKE,
      routingDecisionMode: ROUTING_DECISION_MODE.AUTOMATIC,
      callbackTokenHash: 'tok-recon',
      now,
    });
    p.markAttemptInitiationPending(att.id, now);
    p.recordAttemptUnknown({
      attemptId: att.id,
      reasonCode: 'NETWORK_TIMEOUT',
      nextReconcileAt: now,
      actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
      now,
    });
    await paymentRepo.save(p);

    const clock = { now: () => new Date(now.getTime() + 120_000) };
    const secretResolver = {
      hasCredential: () => true,
      resolveCredential: () => ({ merchantKey: 'mk-test' }),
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
      buildCallbackUrl: () => 'http://localhost:3000/payments/callbacks/fake',
    };

    // Expiration job must NOT expire REQUIRES_RECONCILIATION payment even past deadline!
    const expirationSvc = new PaymentExpirationService(
      paymentRepo,
      outboxRepo,
      txRunner,
      clock,
      logger,
    );
    expect(await expirationSvc.expireDuePayments()).toBe(0);

    // Reconciliation inquires provider and recovers SUCCEEDED!
    fakeGateway.setScenario(att.id, {
      inquireOutcome: {
        outcome: 'SUCCEEDED',
        providerTransactionId: 'recon-tx-1',
        verifiedAmountInToman: 200_000,
        verifiedCurrency: 'TOMAN',
        verifiedAt: new Date(now.getTime() + 120_000),
      },
    });
    const settlementSvc = new PaymentSettlementService(
      paymentRepo,
      refundRepo,
      accountRepo,
      healthRepo,
      outboxRepo,
      inboxRepo,
      initiationOpRepo,
      settlementRecoveryRepo,
      orderContract,
      registry,
      secretResolver,
      configPort,
      txRunner,
      clock,
      logger,
    );
    const refundExecSvc = new PaymentRefundExecutionService(
      refundRepo,
      paymentRepo,
      accountRepo,
      outboxRepo,
      orderContract,
      registry,
      secretResolver,
      configPort,
      txRunner,
      clock,
      logger,
    );
    const reconSvc = new PaymentReconciliationService(
      paymentRepo,
      refundRepo,
      outboxRepo,
      initiationOpRepo,
      settlementRecoveryRepo,
      configPort,
      txRunner,
      settlementSvc,
      refundExecSvc,
      clock,
      logger,
    );

    const reconResult = await reconSvc.runReconciliationBatch();
    expect(reconResult.reconciledAttempts).toBe(1);

    const settled = await paymentRepo.findById(p.id);
    expect(settled?.status).toBe(PAYMENT_STATUS.SUCCEEDED);
    expect(settled?.getSucceededAttempt()?.providerTransactionId).toBe(
      'recon-tx-1',
    );

    const updatedOrder = await prisma.order.findUnique({
      where: { id: orderId },
    });
    expect(updatedOrder?.paymentStatus).toBe('PAID');

    // Outbox dispatcher claims and logs payment.succeeded locally without falsely marking external PUBLISHED.
    const outboxDispatcher = new PaymentOutboxDispatcherService(
      outboxRepo,
      clock,
      logger,
    );
    const dispatched = await outboxDispatcher.dispatchDueEvents();
    expect(dispatched).toBeGreaterThanOrEqual(1);
    const loggedOutboxRows = await prisma.paymentOutboxEvent.findMany({
      where: { paymentId: settled!.id },
    });
    expect(loggedOutboxRows.length).toBeGreaterThanOrEqual(1);
    for (const row of loggedOutboxRows) {
      expect(row.status).toBe('LOCAL_LOG_ACKNOWLEDGED');
      expect(row.deliverySink).toBe('LOCAL_LOG_V1');
      expect(row.publishedAt).toBeNull();
    }

    // Verify RETRYABLE_FAILURE -> retry reclaim -> DEAD semantics on outbox event.
    const failEventId = randomUUID();
    await prisma.paymentOutboxEvent.create({
      data: {
        id: failEventId,
        eventType: 'payment.test_retry',
        schemaVersion: 1,
        aggregateType: 'Payment',
        aggregateId: settled!.id,
        organizationId: orgId,
        branchId,
        orderId,
        paymentId: settled!.id,
        payload: { id: failEventId },
        status: 'PENDING',
        attempts: 0,
        nextAttemptAt: new Date(now.getTime() - 1_000),
        occurredAt: now,
      },
    });
    const failingDispatcher = new PaymentOutboxDispatcherService(
      outboxRepo,
      clock,
      logger,
      {
        deliver: async () => ({
          kind: 'RETRYABLE_FAILURE',
          errorCode: 'BROKER_TIMEOUT',
        }),
      },
    );
    await failingDispatcher.dispatchDueEvents();
    const afterFirstFail = await prisma.paymentOutboxEvent.findUniqueOrThrow({
      where: { id: failEventId },
    });
    expect(afterFirstFail.status).toBe('RETRYABLE_FAILURE');
    expect(afterFirstFail.attempts).toBe(1);
    expect(afterFirstFail.lastErrorCode).toBe('BROKER_TIMEOUT');

    await prisma.paymentOutboxEvent.update({
      where: { id: failEventId },
      data: {
        attempts: 7,
        nextAttemptAt: new Date(now.getTime() - 1_000),
      },
    });
    await failingDispatcher.dispatchDueEvents();
    const deadRow = await prisma.paymentOutboxEvent.findUniqueOrThrow({
      where: { id: failEventId },
    });
    expect(deadRow.status).toBe('DEAD');
    expect(deadRow.attempts).toBe(8);

    // Concurrent Branch-rejection refund calls must create EXACTLY ONE REQUESTED refund!
    const branchRejSvc = new PaymentBranchRejectionService(
      paymentRepo,
      refundRepo,
      outboxRepo,
    );
    const [rA, rB] = await Promise.all([
      txRunner.execute((tx) =>
        branchRejSvc.createRefundRequestForBranchRejection(
          {
            organizationId: orgId,
            branchId,
            orderId,
            rejectedByUserId: 'staff-1',
            reason: 'Out of stock',
            occurredAt: new Date(now.getTime() + 180_000),
          },
          tx,
        ),
      ),
      txRunner.execute((tx) =>
        branchRejSvc.createRefundRequestForBranchRejection(
          {
            organizationId: orgId,
            branchId,
            orderId,
            rejectedByUserId: 'staff-1',
            reason: 'Out of stock',
            occurredAt: new Date(now.getTime() + 180_000),
          },
          tx,
        ),
      ),
    ]);
    expect(rA!.refundId).toBe(rB!.refundId);
    expect([rA!.created, rB!.created].filter(Boolean)).toHaveLength(1);
    expect(rA!.status).toBe(REFUND_STATUS.REQUESTED);

    // Concurrent settlement calls against already-settled payment remain safe.
    const [s1, s2] = await Promise.all([
      settlementSvc.verifyOrInquireAttempt({
        attemptId: att.id,
        mode: 'VERIFY',
        actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
        providerTransactionIdHint: 'recon-tx-1',
      }),
      settlementSvc.verifyOrInquireAttempt({
        attemptId: att.id,
        mode: 'VERIFY',
        actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
        providerTransactionIdHint: 'recon-tx-1',
      }),
    ]);
    expect(s1.status).toBe(PAYMENT_STATUS.SUCCEEDED);
    expect(s2.status).toBe(PAYMENT_STATUS.SUCCEEDED);

    // Keep unused reference check
    expect(
      ProviderTransactionRef.create({ providerTransactionId: 'recon-tx-1' }),
    ).toBeDefined();
  });

  it('enforces global uniqueness on MerchantAccount.credentialSecretRef across organizations', async () => {
    const now = new Date('2026-12-30T10:00:00.000Z');
    const orgA = randomUUID();
    const orgB = randomUUID();
    const sharedRef = `SHARED_REF_${randomUUID().slice(0, 8).toUpperCase()}`;

    infrastructure.cleanup.add(async () => {
      await prisma.merchantAccount.deleteMany({
        where: { organizationId: { in: [orgA, orgB] } },
      });
    });

    const accA = MerchantAccount.create({
      id: new UniqueId(randomUUID()),
      organizationId: orgA,
      provider: GatewayProviderCode.FAKE,
      displayName: 'Org A Global Unique',
      environment: MERCHANT_ACCOUNT_ENVIRONMENT.SANDBOX,
      credentialSecretRef: CredentialSecretRef.create(sharedRef),
      now,
    });
    const accB = MerchantAccount.create({
      id: new UniqueId(randomUUID()),
      organizationId: orgB,
      provider: GatewayProviderCode.FAKE,
      displayName: 'Org B Cross-Tenant Attempt',
      environment: MERCHANT_ACCOUNT_ENVIRONMENT.SANDBOX,
      credentialSecretRef: CredentialSecretRef.create(sharedRef),
      now,
    });

    await accountRepo.save(accA);
    await expect(accountRepo.save(accB)).rejects.toThrow(
      DuplicateMerchantAccountError,
    );

    const resolved = await accountRepo.findByCredentialSecretRef(sharedRef);
    expect(resolved?.id).toBe(accA.id);
    expect(resolved?.organizationId).toBe(orgA);
  });

  it('Phases 21-22: enforces SQL financial CHECK invariants and ON DELETE RESTRICT protection on financial history', async () => {
    const orgId = randomUUID();
    const branchId = randomUUID();
    const orderId = randomUUID();
    const now = new Date('2026-12-30T10:00:00.000Z');
    const account = await seedAccount(orgId, 'SQL_INV');

    infrastructure.cleanup.add(async () => {
      await prisma.refundStatusHistory.deleteMany({
        where: { refund: { organizationId: orgId } },
      });
      await prisma.refund.deleteMany({ where: { organizationId: orgId } });
      await prisma.paymentAttempt.deleteMany({
        where: { payment: { organizationId: orgId } },
      });
      await prisma.paymentStatusHistory.deleteMany({
        where: { payment: { organizationId: orgId } },
      });
      await prisma.paymentInitiationOperation.deleteMany({
        where: { organizationId: orgId },
      });
      await prisma.payment.deleteMany({ where: { organizationId: orgId } });
      await prisma.merchantAccount.deleteMany({
        where: { organizationId: orgId },
      });
    });

    // 1. Direct DB write violating payments_order_amount_positive_chk / payable_sum_chk fails
    await expect(
      prisma.payment.create({
        data: {
          id: randomUUID(),
          organizationId: orgId,
          branchId,
          orderId,
          customerId: 'cust-sql',
          pricingQuoteId: `q-${orderId}`,
          orderPayableAmountInToman: 0n,
          gatewayFeeAmountInToman: 0n,
          payableAmountInToman: 0n,
          refundedAmountInToman: 0n,
          status: 'PENDING',
          expiresAt: new Date(now.getTime() + 900_000),
        },
      }),
    ).rejects.toThrow();

    await expect(
      prisma.payment.create({
        data: {
          id: randomUUID(),
          organizationId: orgId,
          branchId,
          orderId,
          customerId: 'cust-sql',
          pricingQuoteId: `q-${orderId}`,
          orderPayableAmountInToman: 100_000n,
          gatewayFeeAmountInToman: 0n,
          payableAmountInToman: 120_000n, // violates sum = order + fee
          refundedAmountInToman: 0n,
          status: 'PENDING',
          expiresAt: new Date(now.getTime() + 900_000),
        },
      }),
    ).rejects.toThrow();

    // 2. Persist valid settled Payment + Attempt + Refund, verify over-refund CHECK rejection
    const payment = Payment.create({
      organizationId: orgId,
      branchId,
      orderId,
      customerId: 'cust-sql',
      pricingQuoteId: `q-${orderId}`,
      orderPayableAmount: PaymentMoney.fromPositiveToman(100_000),
      idempotencyKey: IdempotencyKey.create('idem-sql-1'),
      requestFingerprint: 'fp-sql',
      expiresAt: new Date(now.getTime() + 900_000),
      now,
    });
    const att = payment.startAttempt({
      merchantAccountId: account.id,
      provider: GatewayProviderCode.FAKE,
      routingDecisionMode: ROUTING_DECISION_MODE.AUTOMATIC,
      callbackTokenHash: 'hash-sql-1',
      now,
    });
    payment.markAttemptInitiationPending(att.id, now);
    payment.markAttemptAwaitingCustomer({
      attemptId: att.id,
      providerTransactionId: 'tx-sql-1',
      providerReference: 'ref-sql-1',
      redirectUrl: 'https://fake.local/pay',
      now,
    });
    payment.recordAttemptSucceeded({
      attemptId: att.id,
      evidence: {
        provider: GatewayProviderCode.FAKE,
        merchantAccountId: account.id,
        amount: PaymentMoney.fromPositiveToman(100_000),
        transactionRef: ProviderTransactionRef.create({
          providerTransactionId: 'tx-sql-1',
          providerReference: 'ref-sql-1',
        }),
        verifiedAt: now,
      },
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      actorUserId: null,
    });
    await paymentRepo.save(payment);

    await expect(
      prisma.payment.update({
        where: { id: payment.id },
        data: { refundedAmountInToman: 100_001n, status: 'PARTIALLY_REFUNDED' },
      }),
    ).rejects.toThrow();

    await expect(
      prisma.refund.create({
        data: {
          id: randomUUID(),
          organizationId: orgId,
          branchId,
          orderId,
          paymentId: payment.id,
          paymentAttemptId: att.id,
          provider: 'FAKE',
          merchantAccountId: account.id,
          providerTransactionId: 'tx-sql-1',
          sourceType: 'MANUAL_REQUEST',
          amountInToman: 0n, // violates refunds_amount_positive_chk
          status: 'REQUESTED',
          idempotencyKey: 'rfd-sql-zero',
          requestFingerprint: 'fp',
          requestedByUserId: 'staff-1',
          requestedAt: now,
        },
      }),
    ).rejects.toThrow();

    // 3. Phase 22: Parent deletion fails with FK RESTRICT while financial history exists
    await expect(
      prisma.payment.delete({ where: { id: payment.id } }),
    ).rejects.toThrow();

    // 4. Phase 24: Safe pruning of expired PaymentInitiationOperation preserves referenced rows
    const oldDate = new Date(now.getTime() - 40 * 86_400_000);
    const orphanOpId = randomUUID();
    const linkedOpId = randomUUID();
    await prisma.paymentInitiationOperation.createMany({
      data: [
        {
          id: orphanOpId,
          organizationId: orgId,
          orderId,
          customerId: 'cust-sql',
          paymentId: payment.id,
          idempotencyKey: `orphan-${orphanOpId}`,
          requestFingerprint: 'fp-o',
          status: 'FAILED',
          replayExpiresAt: oldDate,
          createdAt: oldDate,
          updatedAt: oldDate,
        },
        {
          id: linkedOpId,
          organizationId: orgId,
          orderId,
          customerId: 'cust-sql',
          paymentId: payment.id,
          idempotencyKey: `linked-${linkedOpId}`,
          requestFingerprint: 'fp-l',
          status: 'COMPLETED',
          finalAttemptId: att.id,
          replayExpiresAt: oldDate,
          createdAt: oldDate,
          updatedAt: oldDate,
        },
      ],
    });
    await prisma.paymentAttempt.update({
      where: { id: att.id },
      data: { initiationId: linkedOpId },
    });

    const pruned = await initiationOpRepo.pruneExpiredUnreferenced(
      new Date(now.getTime() - 30 * 86_400_000),
      50,
    );
    expect(pruned).toBeGreaterThanOrEqual(1);
    expect(
      await prisma.paymentInitiationOperation.findUnique({
        where: { id: orphanOpId },
      }),
    ).toBeNull();
    expect(
      await prisma.paymentInitiationOperation.findUnique({
        where: { id: linkedOpId },
      }),
    ).not.toBeNull();
  });
});
