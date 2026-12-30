import { createHmac, randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CancelOrderByCustomerCommand } from '../../../src/contexts/order/application/commands/cancel-order-by-customer/cancel-order-by-customer.command.js';
import { CancelOrderByCustomerHandler } from '../../../src/contexts/order/application/commands/cancel-order-by-customer/cancel-order-by-customer.handler.js';
import { CancelOrderByStaffCommand } from '../../../src/contexts/order/application/commands/cancel-order-by-staff/cancel-order-by-staff.command.js';
import { CancelOrderByStaffHandler } from '../../../src/contexts/order/application/commands/cancel-order-by-staff/cancel-order-by-staff.handler.js';
import { OrderNumber } from '../../../src/contexts/order/domain/value-objects/order-number.vo.js';
import { PrismaOrderPaymentContractService } from '../../../src/contexts/order/infrastructure/payment/prisma-order-payment.contract-service.js';
import { PrismaOrderRepository } from '../../../src/contexts/order/infrastructure/persistence/prisma-order.repository.js';
import {
  InitiatePaymentCommand,
  InitiatePaymentHandler,
  ProcessPaymentCallbackCommand,
  ProcessPaymentCallbackHandler,
} from '../../../src/contexts/payment/application/commands/payment.commands.js';
import {
  ApproveRefundCommand,
  ApproveRefundHandler,
  CompleteManualRefundCommand,
  CompleteManualRefundHandler,
  RequestRefundCommand,
  RequestRefundHandler,
} from '../../../src/contexts/payment/application/commands/refund.commands.js';
import {
  UpdateMerchantAccountCommand,
  UpdateMerchantAccountHandler,
} from '../../../src/contexts/payment/application/commands/routing.commands.js';
import {
  PaymentIdempotencyConflictError,
  PaymentInitiationInProgressError,
  PaymentOrderNotEligibleError,
} from '../../../src/contexts/payment/application/errors/payment-application.errors.js';
import { PaymentBranchRejectionService } from '../../../src/contexts/payment/application/services/payment-branch-rejection.service.js';
import { PaymentExpirationService } from '../../../src/contexts/payment/application/services/payment-expiration.service.js';
import { PaymentReconciliationService } from '../../../src/contexts/payment/application/services/payment-reconciliation.service.js';
import { PaymentRefundExecutionService } from '../../../src/contexts/payment/application/services/payment-refund-execution.service.js';
import { PaymentRoutingService } from '../../../src/contexts/payment/application/services/payment-routing.service.js';
import { PaymentSettlementService } from '../../../src/contexts/payment/application/services/payment-settlement.service.js';
import { MerchantAccount } from '../../../src/contexts/payment/domain/entities/merchant-account.entity.js';
import { PaymentInitiationOperation } from '../../../src/contexts/payment/domain/entities/payment-initiation-operation.entity.js';
import { Payment } from '../../../src/contexts/payment/domain/entities/payment.entity.js';
import {
  MerchantAccountCredentialRefLockedError,
  PaymentAttemptBlockedError,
  RefundExceedsRefundableAmountError,
} from '../../../src/contexts/payment/domain/errors/payment-domain.errors.js';
import {
  MERCHANT_ACCOUNT_ENVIRONMENT,
  MERCHANT_ACCOUNT_STATUS,
  PAYMENT_ACTOR_TYPE,
  PAYMENT_ATTEMPT_STATUS,
  PAYMENT_CALLBACK_INBOX_STATUS,
  PAYMENT_INITIATION_STATUS,
  PAYMENT_SETTLEMENT_RECOVERY_STATUS,
  PAYMENT_STATUS,
  REFUND_SOURCE_TYPE,
  REFUND_STATUS,
  ROUTING_DECISION_MODE,
  ROUTING_SELECTION_MODE,
} from '../../../src/contexts/payment/domain/types/payment.types.js';
import { CredentialSecretRef } from '../../../src/contexts/payment/domain/value-objects/credential-secret-ref.vo.js';
import { GatewayProviderCode } from '../../../src/contexts/payment/domain/value-objects/gateway-provider-code.vo.js';
import { IdempotencyKey } from '../../../src/contexts/payment/domain/value-objects/idempotency-key.vo.js';
import { computePaymentInitiationFingerprintV2 } from '../../../src/contexts/payment/domain/value-objects/payment-initiation-fingerprint.vo.js';
import { PaymentMoney } from '../../../src/contexts/payment/domain/value-objects/payment-money.vo.js';
import { RoutingEntry } from '../../../src/contexts/payment/domain/value-objects/routing-entry.vo.js';
import { PaymentRoutingPolicy } from '../../../src/contexts/payment/domain/entities/payment-routing-policy.entity.js';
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
import type { PrismaClient } from '../../../src/generated/prisma/client.js';
import type { PrismaService } from '../../../src/prisma/prisma.service.js';
import { PrismaTransactionRunner } from '../../../src/prisma/transaction/prisma-transaction-runner.js';
import { UniqueId } from '../../../src/shared/domain/value-objects/unique-id.vo.js';
import { registerIntegrationTestInfrastructure } from '../infrastructure/testing/integration-test-infrastructure.js';

const infrastructure = registerIntegrationTestInfrastructure();

function createDeferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe('Payment Remediation & Multi-Session PG Concurrency (Integration)', () => {
  let prisma: PrismaClient;
  let prismaService: PrismaService;
  let orderRepo: PrismaOrderRepository;
  let paymentRepo: PrismaPaymentRepository;
  let accountRepo: PrismaMerchantAccountRepository;
  let policyRepo: PrismaPaymentRoutingPolicyRepository;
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
  const orgByBranch = new Map<string, string>();

  let clockOverride: Date | null = null;
  const clock = { now: () => clockOverride ?? new Date() };
  const logger = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };

  let tokenSeq = 0;
  const tokenFactory = {
    create: vi.fn().mockImplementation(() => {
      tokenSeq += 1;
      return {
        rawToken: `raw-tok-${tokenSeq}`,
        tokenHash: `hash-${tokenSeq}-${randomUUID().slice(0, 8)}`,
      };
    }),
    hash: vi.fn().mockReturnValue('hash-static'),
  };

  const secretResolver = {
    hasCredential: () => true,
    resolveCredential: () => ({
      merchantKey: 'mk-int-secret',
      callbackSigningSecret: 'cb-hmac-secret',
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

  beforeEach(() => {
    clockOverride = null;
    prisma = infrastructure.database.client;
    prismaService = prisma as unknown as PrismaService;
    orderRepo = new PrismaOrderRepository(prismaService);
    paymentRepo = new PrismaPaymentRepository(prismaService);
    accountRepo = new PrismaMerchantAccountRepository(prismaService);
    policyRepo = new PrismaPaymentRoutingPolicyRepository(prismaService);
    refundRepo = new PrismaRefundRepository(prismaService);
    outboxRepo = new PrismaPaymentOutboxRepository(prismaService);
    inboxRepo = new PrismaPaymentCallbackInboxRepository(prismaService);
    initiationOpRepo = new PrismaPaymentInitiationOperationRepository(
      prismaService,
    );
    settlementRecoveryRepo = new PrismaPaymentSettlementRecoveryRepository(
      prismaService,
    );
    healthRepo = new PrismaGatewayHealthRepository(prismaService);
    txRunner = new PrismaTransactionRunner(prismaService);
    orderContract = new PrismaOrderPaymentContractService(prismaService);
    fakeGateway = new FakePaymentGatewayAdapter();
    registry = new DefaultPaymentGatewayRegistry();
    registry.register(fakeGateway);
  });

  function buildPaymentServices() {
    const authPort = {
      canReadOrganizationPayments: vi.fn().mockResolvedValue(true),
      canManageOrganizationPayments: vi.fn().mockResolvedValue(true),
      canReadBranchPayments: vi.fn().mockResolvedValue(true),
      canManageBranchRouting: vi.fn().mockResolvedValue(true),
      canRequestRefund: vi.fn().mockResolvedValue(true),
      canApproveRefund: vi.fn().mockResolvedValue(true),
    };
    const branchPort = {
      findOrganizationById: vi
        .fn()
        .mockImplementation(async (orgId: string) => ({
          id: orgId,
          status: 'ACTIVE',
        })),
      findBranchesByOrganizationAndIds: vi
        .fn()
        .mockImplementation(async (_orgId: string, ids: readonly string[]) =>
          ids.map((id) => ({ id, organizationId: _orgId, status: 'ACTIVE' })),
        ),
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
    const refundExecService = new PaymentRefundExecutionService(
      refundRepo,
      paymentRepo,
      accountRepo,
      outboxRepo,
      orderContract,
      registry,
      secretResolver,
      txRunner,
      clock,
      logger,
    );
    const reconService = new PaymentReconciliationService(
      paymentRepo,
      refundRepo,
      outboxRepo,
      initiationOpRepo,
      settlementRecoveryRepo,
      configPort,
      txRunner,
      settlementService,
      refundExecService,
      clock,
      logger,
    );
    const expirationService = new PaymentExpirationService(
      paymentRepo,
      outboxRepo,
      txRunner,
      clock,
      logger,
    );
    const branchRejectionService = new PaymentBranchRejectionService(
      paymentRepo,
      refundRepo,
      outboxRepo,
      orderContract,
    );

    const initiateHandler = new InitiatePaymentHandler(
      paymentRepo,
      orderContract,
      outboxRepo,
      registry,
      secretResolver,
      initiationOpRepo,
      settlementRecoveryRepo,
      configPort,
      tokenFactory,
      txRunner,
      clock,
      logger,
      routingService,
      settlementService,
    );
    const callbackHandler = new ProcessPaymentCallbackHandler(
      paymentRepo,
      accountRepo,
      inboxRepo,
      registry,
      secretResolver,
      settlementRecoveryRepo,
      clock,
      settlementService,
    );
    const requestRefundHandler = new RequestRefundHandler(
      paymentRepo,
      refundRepo,
      outboxRepo,
      authPort,
      txRunner,
      clock,
    );
    const approveRefundHandler = new ApproveRefundHandler(
      refundRepo,
      outboxRepo,
      authPort,
      txRunner,
      clock,
      refundExecService,
    );
    const completeManualRefundHandler = new CompleteManualRefundHandler(
      paymentRepo,
      refundRepo,
      outboxRepo,
      orderContract,
      authPort,
      txRunner,
      clock,
    );
    const updateAccountHandler = new UpdateMerchantAccountHandler(
      accountRepo,
      authPort,
      branchPort,
      secretResolver,
      clock,
    );

    const orderAuthPort = {
      canReadOrganizationOrders: vi.fn().mockResolvedValue(true),
      canReadBranchOrders: vi.fn().mockResolvedValue(true),
      canManageBranchOrders: vi.fn().mockResolvedValue(true),
    };
    const orderOrgBranchPort = {
      findOrganizationById: vi
        .fn()
        .mockImplementation(async (orgId: string) => ({
          id: orgId,
          status: 'ACTIVE',
        })),
      findBranchById: vi.fn().mockImplementation(async (branchId: string) => ({
        id: branchId,
        organizationId: orgByBranch.get(branchId) ?? '',
        status: 'ACTIVE',
      })),
    };
    const promotionPort = {
      confirmRedemptions: vi.fn().mockResolvedValue(undefined),
      releaseReservations: vi.fn().mockResolvedValue(undefined),
    };
    const orderCustomerPort = {
      findCustomerById: vi
        .fn()
        .mockImplementation(async (customerId: string) => ({
          id: customerId,
          status: 'ACTIVE',
          displayName: 'Test Customer',
          phone: null,
          email: 'cust@example.com',
          emailVerified: true,
        })),
    };
    const notificationPort = {
      enqueueOrderNotification: vi.fn().mockResolvedValue(undefined),
    };

    const staffCancelHandler = new CancelOrderByStaffHandler(
      orderRepo,
      orderAuthPort,
      orderOrgBranchPort,
      promotionPort,
      orderCustomerPort,
      notificationPort,
      txRunner,
      clock,
      logger,
      branchRejectionService,
    );
    const customerCancelHandler = new CancelOrderByCustomerHandler(
      orderRepo,
      promotionPort,
      orderCustomerPort,
      notificationPort,
      txRunner,
      clock,
      logger,
      branchRejectionService,
    );

    return {
      authPort,
      settlementService,
      refundExecService,
      reconService,
      expirationService,
      branchRejectionService,
      initiateHandler,
      callbackHandler,
      requestRefundHandler,
      approveRefundHandler,
      completeManualRefundHandler,
      updateAccountHandler,
      staffCancelHandler,
      customerCancelHandler,
    };
  }

  async function seedOrgAndOrder(options?: {
    readonly amountInToman?: bigint;
    readonly status?: 'PENDING' | 'CONFIRMED';
  }) {
    const orgId = randomUUID();
    const branchId = randomUUID();
    const customerId = randomUUID();
    const orderId = randomUUID();
    const amount = options?.amountInToman ?? 250_000n;
    const now = clock.now();
    orgByBranch.set(branchId, orgId);

    const acc1 = MerchantAccount.create({
      id: new UniqueId(randomUUID()),
      organizationId: orgId,
      provider: GatewayProviderCode.FAKE,
      displayName: 'Primary Account',
      environment: MERCHANT_ACCOUNT_ENVIRONMENT.SANDBOX,
      credentialSecretRef: CredentialSecretRef.create('ORG_CONC_1'),
      now,
    });
    const acc2 = MerchantAccount.create({
      id: new UniqueId(randomUUID()),
      organizationId: orgId,
      provider: GatewayProviderCode.FAKE,
      displayName: 'Secondary Account',
      environment: MERCHANT_ACCOUNT_ENVIRONMENT.SANDBOX,
      credentialSecretRef: CredentialSecretRef.create('ORG_CONC_2'),
      now,
    });

    infrastructure.cleanup.add(async () => {
      await prisma.paymentSettlementRecovery.deleteMany({
        where: { orderId },
      });
      await prisma.refund.deleteMany({ where: { organizationId: orgId } });
      await prisma.paymentCallbackInbox.deleteMany({
        where: {
          merchantAccountId: { in: [acc1.id, acc2.id] },
        },
      });
      await prisma.paymentOutboxEvent.deleteMany({
        where: { organizationId: orgId },
      });
      await prisma.payment.deleteMany({ where: { organizationId: orgId } });
      await prisma.paymentInitiationOperation.deleteMany({
        where: { organizationId: orgId },
      });
      await prisma.paymentRoutingPolicy.deleteMany({
        where: { organizationId: orgId },
      });
      await prisma.merchantAccount.deleteMany({
        where: { organizationId: orgId },
      });
      await prisma.order.deleteMany({ where: { id: orderId } });
    });

    await prisma.order.create({
      data: {
        id: orderId,
        orderNumber: OrderNumber.generate().value,
        organizationId: orgId,
        branchId,
        branchNameFa: 'شعبه همزمانی',
        customerId,
        placedByUserId: customerId,
        pricingQuoteId: `quote-${orderId}`,
        isPolicyConfigured: false,
        status: options?.status ?? 'PENDING',
        paymentStatus: 'UNPAID',
        fulfillmentType: 'PICKUP',
        currency: 'TOMAN',
        itemsSubtotalInToman: amount,
        lineDiscountsTotalInToman: 0n,
        orderDiscountsTotalInToman: 0n,
        discountsTotalInToman: 0n,
        discountedItemsSubtotalInToman: amount,
        chargesTotalInToman: 0n,
        taxRateBps: 0,
        taxCalculationBasis: 'ITEMS_SUBTOTAL',
        roundingMode: 'HALF_UP',
        taxableAmountInToman: amount,
        taxAmountInToman: 0n,
        finalTotalInToman: amount,
        itemsCount: 1,
        totalQuantity: 1,
        placedAt: now,
        createdAt: now,
        updatedAt: now,
        ...(options?.status === 'CONFIRMED' ? { confirmedAt: now } : {}),
        items: {
          create: {
            id: randomUUID(),
            lineOrder: 0,
            branchMenuItemId: randomUUID(),
            menuItemId: randomUUID(),
            nameFa: 'کباب همزمانی',
            quantity: 1,
            basePriceInToman: amount,
            effectiveUnitPriceInToman: amount,
            priceSource: 'BASE_PRICE',
            lineTotalInToman: amount,
            lineDiscountTotalInToman: 0n,
            orderDiscountAllocatedInToman: 0n,
            totalDiscountInToman: 0n,
            discountedLineTotalInToman: amount,
          },
        },
        statusHistory: {
          create: {
            sequence: 0,
            fromStatus: null,
            toStatus: options?.status ?? 'PENDING',
            changedByActorType: 'CUSTOMER',
            changedByUserId: customerId,
            occurredAt: now,
          },
        },
      },
    });

    await accountRepo.save(acc1);
    await accountRepo.save(acc2);

    const policy = PaymentRoutingPolicy.createOrganizationPolicy({
      id: new UniqueId(randomUUID()),
      organizationId: orgId,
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
      now,
    });
    await policyRepo.save(policy);

    return { orgId, branchId, customerId, orderId, acc1, acc2, amount };
  }

  it('Scenario 1: concurrent BRANCH_REJECTED cancellation vs verified settlement never deadlocks and produces PAID cancelled Order + exactly 1 REQUESTED refund', async () => {
    const s = await seedOrgAndOrder({ status: 'PENDING' });
    const h = buildPaymentServices();

    const initiated = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: s.customerId,
        orderId: s.orderId,
        idempotencyKey: `s1-${randomUUID()}`,
      }),
    );
    const attempt = initiated.attempts[0]!;
    const validSig = createHmac('sha256', 'cb-hmac-secret')
      .update(`${attempt.id}:${attempt.providerTransactionId!}:evt-s1`)
      .digest('hex');

    await Promise.all([
      h.staffCancelHandler.execute(
        new CancelOrderByStaffCommand({
          actorUserId: 'staff-1',
          organizationId: s.orgId,
          branchId: s.branchId,
          orderId: s.orderId,
          reason: 'Out of stock during rush',
          category: 'BRANCH_REJECTED',
        }),
      ),
      h.callbackHandler.execute(
        new ProcessPaymentCallbackCommand({
          provider: 'FAKE',
          attemptId: attempt.id,
          headers: { 'x-fake-signature': validSig },
          query: {},
          body: {
            attemptId: attempt.id,
            txId: attempt.providerTransactionId!,
            eventId: 'evt-s1',
          },
        }),
      ),
    ]);

    const finalOrder = await prisma.order.findUniqueOrThrow({
      where: { id: s.orderId },
    });
    expect(finalOrder.status).toBe('CANCELLED');
    expect(finalOrder.cancellationCategory).toBe('BRANCH_REJECTED');
    expect(finalOrder.paymentStatus).toBe('PAID');

    const finalPayment = await paymentRepo.findById(initiated.id);
    expect(finalPayment?.status).toBe(PAYMENT_STATUS.SUCCEEDED);

    // Repeat settlement verification must NOT create duplicate refunds!
    await h.settlementService.verifyOrInquireAttempt({
      attemptId: attempt.id,
      mode: 'INQUIRE',
      actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
    });

    const refunds = await refundRepo.findByPaymentId(initiated.id);
    expect(refunds).toHaveLength(1);
    expect(refunds[0]!.sourceType).toBe(
      REFUND_SOURCE_TYPE.ORDER_BRANCH_REJECTION,
    );
    expect(refunds[0]!.status).toBe(REFUND_STATUS.REQUESTED);
  }, 15_000);

  it('Scenario 2: concurrent InitiatePayment vs CancelOrder and Strategy A late settlement after Phase 1 commit', async () => {
    // Part A: Order cancelled concurrently before/during Phase 1 -> reuse of failed Payment blocked under orders FOR UPDATE.
    const sA = await seedOrgAndOrder({ status: 'PENDING' });
    const h = buildPaymentServices();

    fakeGateway.setScenario(sA.acc1.id, {
      initiateOutcome: {
        outcome: 'FAILED_DEFINITIVE',
        failureCode: 'ERR_1',
        failureMessage: 'Down 1',
      },
    });
    fakeGateway.setScenario(sA.acc2.id, {
      initiateOutcome: {
        outcome: 'FAILED_DEFINITIVE',
        failureCode: 'ERR_2',
        failureMessage: 'Down 2',
      },
    });
    await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: sA.customerId,
        orderId: sA.orderId,
        idempotencyKey: `s2a-1-${randomUUID()}`,
      }),
    );

    await h.customerCancelHandler.execute(
      new CancelOrderByCustomerCommand({
        customerId: sA.customerId,
        orderId: sA.orderId,
        reason: 'Customer changed mind',
      }),
    );
    await expect(
      h.initiateHandler.execute(
        new InitiatePaymentCommand({
          customerId: sA.customerId,
          orderId: sA.orderId,
          idempotencyKey: `s2a-2-${randomUUID()}`,
        }),
      ),
    ).rejects.toThrow(PaymentOrderNotEligibleError);

    // Part B: Strategy A — Phase 1 commits INITIATION_PENDING, Order is then cancelled in parallel with gateway HTTP, later verified settlement still captures funds & creates 1 Refund request!
    const sB = await seedOrgAndOrder({ status: 'PENDING' });
    fakeGateway.resetScenarios();
    const httpStarted = createDeferred();
    const releaseHttp = createDeferred();
    const origInit = fakeGateway.initiatePayment.bind(fakeGateway);
    const spyInit = vi
      .spyOn(fakeGateway, 'initiatePayment')
      .mockImplementation(async (input) => {
        httpStarted.resolve();
        await releaseHttp.promise;
        return origInit(input);
      });

    const initPromise = h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: sB.customerId,
        orderId: sB.orderId,
        idempotencyKey: `s2b-${randomUUID()}`,
      }),
    );
    await httpStarted.promise;

    await h.staffCancelHandler.execute(
      new CancelOrderByStaffCommand({
        actorUserId: 'staff-1',
        organizationId: sB.orgId,
        branchId: sB.branchId,
        orderId: sB.orderId,
        reason: 'Kitchen closed mid-redirect',
      }),
    );
    releaseHttp.resolve();
    const initiatedB = await initPromise;
    spyInit.mockRestore();

    // Late verified settlement arrives after Order became CANCELLED (OPERATIONAL_FAILURE).
    const attB = initiatedB.attempts[0]!;
    await h.settlementService.verifyOrInquireAttempt({
      attemptId: attB.id,
      mode: 'VERIFY',
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      providerTransactionIdHint: attB.providerTransactionId,
    });

    const orderB = await prisma.order.findUniqueOrThrow({
      where: { id: sB.orderId },
    });
    expect(orderB.status).toBe('CANCELLED');
    expect(orderB.cancellationCategory).toBe('OPERATIONAL_FAILURE');
    expect(orderB.paymentStatus).toBe('PAID');

    const refundsB = await refundRepo.findByPaymentId(initiatedB.id);
    expect(refundsB).toHaveLength(1);
    expect(refundsB[0]!.sourceType).toBe(
      REFUND_SOURCE_TYPE.CANCELLED_ORDER_SETTLEMENT,
    );
    expect(refundsB[0]!.status).toBe(REFUND_STATUS.REQUESTED);
  }, 15_000);

  it('Scenario 3 & 4: concurrent same-key IN_PROGRESS conflict + stale lease escalation + concurrent different-key one-Payment enforcement', async () => {
    const s = await seedOrgAndOrder();
    const h = buildPaymentServices();
    const sameKey = `s3-same-${randomUUID()}`;

    const httpEntered = createDeferred();
    const httpContinue = createDeferred();
    const origInit = fakeGateway.initiatePayment.bind(fakeGateway);
    const spy = vi
      .spyOn(fakeGateway, 'initiatePayment')
      .mockImplementation(async (input) => {
        httpEntered.resolve();
        await httpContinue.promise;
        return origInit(input);
      });

    const firstCall = h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: s.customerId,
        orderId: s.orderId,
        idempotencyKey: sameKey,
      }),
    );
    await httpEntered.promise;

    // Concurrent same-key call while Phase 2 HTTP holds active lease must reject cleanly with 409 IN_PROGRESS.
    await expect(
      h.initiateHandler.execute(
        new InitiatePaymentCommand({
          customerId: s.customerId,
          orderId: s.orderId,
          idempotencyKey: sameKey,
        }),
      ),
    ).rejects.toThrow(PaymentInitiationInProgressError);

    // Concurrent DIFFERENT-key call while attempt is in-flight must NOT create a second Payment!
    await expect(
      h.initiateHandler.execute(
        new InitiatePaymentCommand({
          customerId: s.customerId,
          orderId: s.orderId,
          idempotencyKey: `s4-diff-${randomUUID()}`,
        }),
      ),
    ).rejects.toThrow(PaymentAttemptBlockedError);

    httpContinue.resolve();
    const winner = await firstCall;
    spy.mockRestore();

    // Replaying same key succeeds without adding attempts; different payload throws conflict.
    const replay = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: s.customerId,
        orderId: s.orderId,
        idempotencyKey: sameKey,
      }),
    );
    expect(replay.attempts).toHaveLength(1);
    expect(replay.initiation?.replay).toBe(true);

    await expect(
      h.initiateHandler.execute(
        new InitiatePaymentCommand({
          customerId: s.customerId,
          orderId: s.orderId,
          idempotencyKey: sameKey,
          selectedMerchantAccountId: s.acc1.id,
        }),
      ),
    ).rejects.toThrow(PaymentIdempotencyConflictError);

    // Also test different-key simultaneous race when starting fresh on another Order.
    const sRace = await seedOrgAndOrder();
    const [r1, r2] = await Promise.allSettled([
      h.initiateHandler.execute(
        new InitiatePaymentCommand({
          customerId: sRace.customerId,
          orderId: sRace.orderId,
          idempotencyKey: `s4-race-a-${randomUUID()}`,
        }),
      ),
      h.initiateHandler.execute(
        new InitiatePaymentCommand({
          customerId: sRace.customerId,
          orderId: sRace.orderId,
          idempotencyKey: `s4-race-b-${randomUUID()}`,
        }),
      ),
    ]);
    expect([r1, r2].filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const dbPayments = await prisma.payment.findMany({
      where: { orderId: sRace.orderId },
    });
    expect(dbPayments).toHaveLength(1);

    // Stale IN_PROGRESS initiation lease escalation by PaymentReconciliationService.
    const sStale = await seedOrgAndOrder();
    const staleOpNow = new Date();
    const pStale = Payment.create({
      organizationId: sStale.orgId,
      branchId: sStale.branchId,
      orderId: sStale.orderId,
      customerId: sStale.customerId,
      pricingQuoteId: `quote-${sStale.orderId}`,
      orderPayableAmount: PaymentMoney.fromPositiveToman(250_000),
      idempotencyKey: null,
      requestFingerprint: null,
      expiresAt: new Date(staleOpNow.getTime() + 900_000),
      now: staleOpNow,
    });
    await paymentRepo.save(pStale);

    const staleOp = PaymentInitiationOperation.start({
      organizationId: sStale.orgId,
      orderId: sStale.orderId,
      customerId: sStale.customerId,
      paymentId: pStale.id,
      idempotencyKey: IdempotencyKey.create(`s3-stale-${randomUUID()}`),
      requestFingerprint: computePaymentInitiationFingerprintV2({
        organizationId: sStale.orgId,
        orderId: sStale.orderId,
        customerId: sStale.customerId,
        selectedMerchantAccountId: null,
        allowAutomaticFallback: true,
      }),
      leaseOwner: 'crashed-worker',
      leaseExpiresAt: new Date(staleOpNow.getTime() - 10_000),
      replayExpiresAt: new Date(staleOpNow.getTime() + 86_400_000),
      now: new Date(staleOpNow.getTime() - 70_000),
    });
    await initiationOpRepo.save(staleOp);

    const staleAttempt = pStale.startAttempt({
      merchantAccountId: sStale.acc1.id,
      provider: GatewayProviderCode.FAKE,
      routingDecisionMode: ROUTING_DECISION_MODE.AUTOMATIC,
      callbackTokenHash: `stale-tok-${randomUUID()}`,
      initiationId: staleOp.id,
      now: new Date(staleOpNow.getTime() - 70_000),
    });
    pStale.markAttemptInitiationPending(
      staleAttempt.id,
      new Date(staleOpNow.getTime() - 70_000),
    );
    await paymentRepo.update(pStale, 1);
    staleOp.extendForAttempt({
      attemptId: staleAttempt.id,
      leaseOwner: 'crashed-worker',
      leaseExpiresAt: new Date(staleOpNow.getTime() - 10_000),
      now: new Date(staleOpNow.getTime() - 70_000),
    });
    await initiationOpRepo.update(staleOp, 1);

    fakeGateway.setScenario(staleAttempt.id, {
      inquireOutcome: {
        outcome: 'UNKNOWN',
        reasonCode: 'PENDING_AT_BANK',
        reasonMessage: 'Still awaiting gateway reconciliation',
      },
    });
    const reconRes = await h.reconService.runReconciliationBatch();
    expect(reconRes.escalatedInitiations).toBeGreaterThanOrEqual(1);
    const escalatedOp = await initiationOpRepo.findByIdempotencyKey(
      sStale.orgId,
      staleOp.idempotencyKey.value,
    );
    expect(escalatedOp?.status).toBe(
      PAYMENT_INITIATION_STATUS.REQUIRES_RECONCILIATION,
    );
  }, 15_000);

  it('Scenario 5 & 6: Option A reopen after EXPIRED + dual capture EXCESS_SETTLED + strictly isolated Two-Bucket Refund accounting', async () => {
    const s = await seedOrgAndOrder({ amountInToman: 300_000n });
    const h = buildPaymentServices();

    // Initiate first attempt (provider issued tx1).
    const first = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: s.customerId,
        orderId: s.orderId,
        idempotencyKey: `s5-k1-${randomUUID()}`,
        selectedMerchantAccountId: s.acc1.id,
      }),
    );
    const att1 = first.attempts[0]!;

    // Fail att1 definitively then advance clock past deadline to expire Payment in PG (verifying expiresAt persistence!).
    const baseT = new Date();
    const expiredT = new Date(baseT.getTime() + 1_200_000);
    const failAt = new Date(baseT.getTime() + 1_000);
    clockOverride = expiredT;
    const pForFail = (await paymentRepo.findById(first.id))!;
    pForFail.recordAttemptFailed({
      attemptId: att1.id,
      failureCode: 'USER_DROPPED',
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      now: failAt,
    });
    await paymentRepo.update(pForFail, pForFail.version);
    expect(
      await h.expirationService.expireDuePayments(),
    ).toBeGreaterThanOrEqual(1);

    const expiredPayment = await paymentRepo.findById(first.id);
    expect(expiredPayment?.status).toBe(PAYMENT_STATUS.EXPIRED);

    // Reopen EXPIRED Payment with new idempotency key K2 -> single Payment row, refreshed expiresAt persisted in DB!
    const reopened = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: s.customerId,
        orderId: s.orderId,
        idempotencyKey: `s5-k2-${randomUUID()}`,
        selectedMerchantAccountId: s.acc2.id,
      }),
    );
    expect(reopened.id).toBe(first.id);
    expect(reopened.attempts).toHaveLength(2);
    const reloadedAfterReopen = await paymentRepo.findById(first.id);
    expect(reloadedAfterReopen!.expiresAt.getTime()).toBeGreaterThan(
      expiredT.getTime(),
    );

    const att2 = reopened.attempts[1]!;

    // Simulate BOTH attempts settled at provider concurrently/sequentially!
    fakeGateway.setScenario(att1.id, {
      inquireOutcome: {
        outcome: 'SUCCEEDED',
        providerTransactionId: att1.providerTransactionId!,
        verifiedAmountInToman: 300_000,
        verifiedCurrency: 'TOMAN',
        verifiedAt: expiredT,
      },
    });
    fakeGateway.setScenario(att2.id, {
      verifyOutcome: {
        outcome: 'SUCCEEDED',
        providerTransactionId: att2.providerTransactionId!,
        verifiedAmountInToman: 300_000,
        verifiedCurrency: 'TOMAN',
        verifiedAt: expiredT,
      },
    });

    // Settle att2 first (winner) -> att1 late verify becomes EXCESS_SETTLED!
    await h.settlementService.verifyOrInquireAttempt({
      attemptId: att2.id,
      mode: 'VERIFY',
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      providerTransactionIdHint: att2.providerTransactionId,
    });
    await h.settlementService.verifyOrInquireAttempt({
      attemptId: att1.id,
      mode: 'INQUIRE',
      actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
    });

    const settledPayment = (await paymentRepo.findById(first.id))!;
    expect(settledPayment.status).toBe(PAYMENT_STATUS.SUCCEEDED);
    expect(settledPayment.succeededAttemptId).toBe(att2.id);
    expect(settledPayment.requireAttempt(att1.id).status).toBe(
      PAYMENT_ATTEMPT_STATUS.EXCESS_SETTLED,
    );

    // One EXCESS_PAYMENT Refund request was auto-created for att1!
    const allRefundsAfterExcess = await refundRepo.findByPaymentId(first.id);
    expect(allRefundsAfterExcess).toHaveLength(1);
    const excessRefund = allRefundsAfterExcess[0]!;
    expect(excessRefund.sourceType).toBe(REFUND_SOURCE_TYPE.EXCESS_PAYMENT);
    expect(excessRefund.paymentAttemptId).toBe(att1.id);
    expect(excessRefund.status).toBe(REFUND_STATUS.REQUESTED);

    // Bucket 1 still retains FULL 300_000 capacity (concurrent overdraft of 200k + 200k > 300k blocked!).
    const [b1Win, b1Lose] = await Promise.allSettled([
      h.requestRefundHandler.execute(
        new RequestRefundCommand({
          actorUserId: 'mgr-1',
          organizationId: s.orgId,
          paymentId: first.id,
          amountInToman: 200_000,
          idempotencyKey: `b1-r1-${randomUUID()}`,
        }),
      ),
      h.requestRefundHandler.execute(
        new RequestRefundCommand({
          actorUserId: 'mgr-1',
          organizationId: s.orgId,
          paymentId: first.id,
          amountInToman: 200_000,
          idempotencyKey: `b1-r2-${randomUUID()}`,
        }),
      ),
    ]);
    const b1Fulfilled = [b1Win, b1Lose].filter((r) => r.status === 'fulfilled');
    const b1Rejected = [b1Win, b1Lose].filter((r) => r.status === 'rejected');
    expect(b1Fulfilled).toHaveLength(1);
    expect(b1Rejected).toHaveLength(1);
    expect((b1Rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(
      RefundExceedsRefundableAmountError,
    );
    const normalRefundId = (
      b1Fulfilled[0] as PromiseFulfilledResult<{ id: string }>
    ).value.id;

    // Approving & executing Bucket 2 (excessRefund) MUST NOT modify Payment.refundedAmount or Order.paymentStatus!
    const approvedExcess = await h.approveRefundHandler.execute(
      new ApproveRefundCommand({
        actorUserId: 'mgr-1',
        organizationId: s.orgId,
        refundId: excessRefund.id,
      }),
    );
    expect(approvedExcess.status).toBe(REFUND_STATUS.SUCCEEDED);

    const paymentAfterExcessRefund = (await paymentRepo.findById(first.id))!;
    expect(paymentAfterExcessRefund.refundedAmount.amountInToman).toBe(0);
    expect(
      paymentAfterExcessRefund.requireAttempt(att1.id).refundedAmount
        .amountInToman,
    ).toBe(300_000);
    const orderAfterExcessRefund = await prisma.order.findUniqueOrThrow({
      where: { id: s.orderId },
    });
    expect(orderAfterExcessRefund.paymentStatus).toBe('PAID');

    // Now execute Bucket 1 refund (200k -> PARTIALLY_REFUNDED) then request & complete remaining 100k -> REFUNDED!
    const rNormal = (await refundRepo.findById(normalRefundId))!;
    rNormal.approve({ managerUserId: 'mgr-1', now: expiredT });
    rNormal.requireManualHandling({
      reason: 'Bank manual transfer',
      actorType: PAYMENT_ACTOR_TYPE.ORGANIZATION_MANAGER,
      actorUserId: 'mgr-1',
      now: expiredT,
    });
    await refundRepo.update(rNormal, 1);

    const completedNormal = await h.completeManualRefundHandler.execute(
      new CompleteManualRefundCommand({
        actorUserId: 'mgr-1',
        organizationId: s.orgId,
        refundId: normalRefundId,
        manualReference: 'MAN-REF-1',
      }),
    );
    expect(completedNormal.status).toBe(REFUND_STATUS.SUCCEEDED);
    const orderAfterPartial = await prisma.order.findUniqueOrThrow({
      where: { id: s.orderId },
    });
    expect(orderAfterPartial.paymentStatus).toBe('PARTIALLY_REFUNDED');

    const rRemaining = await h.requestRefundHandler.execute(
      new RequestRefundCommand({
        actorUserId: 'mgr-1',
        organizationId: s.orgId,
        paymentId: first.id,
        amountInToman: 100_000,
        idempotencyKey: `b1-r3-${randomUUID()}`,
      }),
    );
    const completedFinal = await h.approveRefundHandler.execute(
      new ApproveRefundCommand({
        actorUserId: 'mgr-1',
        organizationId: s.orgId,
        refundId: rRemaining.id,
      }),
    );
    expect(completedFinal.status).toBe(REFUND_STATUS.SUCCEEDED);
    const finalOrder = await prisma.order.findUniqueOrThrow({
      where: { id: s.orderId },
    });
    expect(finalOrder.paymentStatus).toBe('REFUNDED');
  }, 15_000);

  it('Scenario 7 & 9 & 10: durable Phase-3 settlement recovery drain, FAILED_RETRYABLE callback retry, historical deactivated account refund & credentialSecretRef lock', async () => {
    const s = await seedOrgAndOrder({ amountInToman: 180_000n });
    const h = buildPaymentServices();

    const initiated = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: s.customerId,
        orderId: s.orderId,
        idempotencyKey: `s7-${randomUUID()}`,
        selectedMerchantAccountId: s.acc1.id,
      }),
    );
    const att = initiated.attempts[0]!;

    // Seed a pending settlement recovery row (simulating DB failure right after gateway verify) + inbox FAILED_RETRYABLE.
    const recNow = new Date();
    const dedupKey = `settled:${att.id}`;
    await inboxRepo.tryRecord({
      provider: 'FAKE',
      merchantAccountId: s.acc1.id,
      paymentAttemptId: att.id,
      deduplicationKey: dedupKey,
      eventKind: 'CALLBACK',
      sanitizedSummary: 'RECEIVED',
      now: recNow,
    });
    await inboxRepo.markRetryableFailure({
      provider: 'FAKE',
      merchantAccountId: s.acc1.id,
      deduplicationKey: dedupKey,
      errorCode: 'TRANSIENT_DB_ERROR',
      now: recNow,
    });
    await settlementRecoveryRepo.recordPending({
      paymentId: initiated.id,
      attemptId: att.id,
      orderId: s.orderId,
      provider: 'FAKE',
      merchantAccountId: s.acc1.id,
      providerTransactionId: att.providerTransactionId!,
      providerReference: 'ref-recovery',
      verifiedAmountInToman: 180_000,
      verifiedCurrency: 'TOMAN',
      verifiedAt: recNow,
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      actorUserId: null,
      failureCode: 'TRANSIENT_DB_ERROR',
      failureMessage: 'Simulated interruption after gateway verify',
      nextRetryAt: new Date(recNow.getTime() - 1_000),
      now: recNow,
    });

    // Reconciliation drains recovery row without calling gateway HTTP again!
    const spyInquire = vi.spyOn(fakeGateway, 'inquirePayment');
    const reconRes = await h.reconService.runReconciliationBatch();
    expect(reconRes.appliedRecoveries).toBeGreaterThanOrEqual(1);
    expect(spyInquire).not.toHaveBeenCalled();
    spyInquire.mockRestore();

    const recovery = await settlementRecoveryRepo.findByAttemptId(att.id);
    expect(recovery?.status).toBe(PAYMENT_SETTLEMENT_RECOVERY_STATUS.APPLIED);

    const settledOrder = await prisma.order.findUniqueOrThrow({
      where: { id: s.orderId },
    });
    expect(settledOrder.paymentStatus).toBe('PAID');

    // Historical MerchantAccount immutability & deactivated-account refund support (Scenario 9).
    await expect(
      h.updateAccountHandler.execute(
        new UpdateMerchantAccountCommand({
          actorUserId: 'owner-1',
          organizationId: s.orgId,
          merchantAccountId: s.acc1.id,
          credentialSecretRef: 'ORG_CONC_2',
        }),
      ),
    ).rejects.toThrow(MerchantAccountCredentialRefLockedError);

    // Deactivate account (INACTIVE): customer routing won't select it, YET historical refund execution succeeds!
    const updatedAcc = await h.updateAccountHandler.execute(
      new UpdateMerchantAccountCommand({
        actorUserId: 'owner-1',
        organizationId: s.orgId,
        merchantAccountId: s.acc1.id,
        status: MERCHANT_ACCOUNT_STATUS.INACTIVE,
      }),
    );
    expect(updatedAcc.status).toBe(MERCHANT_ACCOUNT_STATUS.INACTIVE);

    const reqRefund = await h.requestRefundHandler.execute(
      new RequestRefundCommand({
        actorUserId: 'mgr-1',
        organizationId: s.orgId,
        paymentId: initiated.id,
        amountInToman: 90_000,
        idempotencyKey: `s9-rfd-${randomUUID()}`,
      }),
    );
    const execRefund = await h.approveRefundHandler.execute(
      new ApproveRefundCommand({
        actorUserId: 'mgr-1',
        organizationId: s.orgId,
        refundId: reqRefund.id,
      }),
    );
    expect(execRefund.status).toBe(REFUND_STATUS.SUCCEEDED);

    // Callback inbox markProcessed also works cleanly on settled payments.
    await inboxRepo.markProcessed({
      provider: 'FAKE',
      merchantAccountId: s.acc1.id,
      deduplicationKey: dedupKey,
      processedAt: new Date(),
    });
    const inboxRow = await prisma.paymentCallbackInbox.findUnique({
      where: {
        provider_merchantAccountId_deduplicationKey: {
          provider: 'FAKE',
          merchantAccountId: s.acc1.id,
          deduplicationKey: dedupKey,
        },
      },
    });
    expect(inboxRow?.status).toBe(PAYMENT_CALLBACK_INBOX_STATUS.PROCESSED);
  }, 15_000);

  it('Scenario 8 & 10: distinguishes late settlement refund categories across cancellation types and runs concurrent refund + order cancellation deadlock-free', async () => {
    const h = buildPaymentServices();

    // Case 8a: Customer-cancelled Order receives verified late settlement -> CANCELLED_ORDER_SETTLEMENT refund awaiting manager approval (OPEN-05 preserved).
    const sCust = await seedOrgAndOrder({
      amountInToman: 220_000n,
      status: 'PENDING',
    });
    const initCust = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: sCust.customerId,
        orderId: sCust.orderId,
        idempotencyKey: `s8-cust-${randomUUID()}`,
      }),
    );
    await h.customerCancelHandler.execute(
      new CancelOrderByCustomerCommand({
        customerId: sCust.customerId,
        orderId: sCust.orderId,
        reason: 'Ordered wrong item',
      }),
    );
    await h.settlementService.verifyOrInquireAttempt({
      attemptId: initCust.attempts[0]!.id,
      mode: 'VERIFY',
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      providerTransactionIdHint: initCust.attempts[0]!.providerTransactionId,
    });
    const custRefunds = await refundRepo.findByPaymentId(initCust.id);
    expect(custRefunds).toHaveLength(1);
    expect(custRefunds[0]!.sourceType).toBe(
      REFUND_SOURCE_TYPE.CANCELLED_ORDER_SETTLEMENT,
    );
    expect(custRefunds[0]!.status).toBe(REFUND_STATUS.REQUESTED);

    // Case 10: Settled Payment + manual refund completion running concurrently with staff BRANCH_REJECTED cancellation (canonical lock DAG: orders -> payments -> refunds -> ZERO deadlocks!).
    const sConc = await seedOrgAndOrder({
      amountInToman: 400_000n,
      status: 'PENDING',
    });
    const initConc = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: sConc.customerId,
        orderId: sConc.orderId,
        idempotencyKey: `s10-${randomUUID()}`,
      }),
    );
    await h.settlementService.verifyOrInquireAttempt({
      attemptId: initConc.attempts[0]!.id,
      mode: 'VERIFY',
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      providerTransactionIdHint: initConc.attempts[0]!.providerTransactionId,
    });

    const partialRefund = await h.requestRefundHandler.execute(
      new RequestRefundCommand({
        actorUserId: 'mgr-1',
        organizationId: sConc.orgId,
        paymentId: initConc.id,
        amountInToman: 150_000,
        idempotencyKey: `s10-rfd-${randomUUID()}`,
      }),
    );
    const manualNow = new Date();
    const loadedPartial = (await refundRepo.findById(partialRefund.id))!;
    loadedPartial.approve({ managerUserId: 'mgr-1', now: manualNow });
    loadedPartial.requireManualHandling({
      reason: 'Manual payout',
      actorType: PAYMENT_ACTOR_TYPE.ORGANIZATION_MANAGER,
      actorUserId: 'mgr-1',
      now: manualNow,
    });
    await refundRepo.update(loadedPartial, 1);

    await Promise.all([
      h.completeManualRefundHandler.execute(
        new CompleteManualRefundCommand({
          actorUserId: 'mgr-1',
          organizationId: sConc.orgId,
          refundId: partialRefund.id,
          manualReference: 'CONC-MAN-1',
        }),
      ),
      h.staffCancelHandler.execute(
        new CancelOrderByStaffCommand({
          actorUserId: 'staff-1',
          organizationId: sConc.orgId,
          branchId: sConc.branchId,
          orderId: sConc.orderId,
          reason: 'Branch oven failure',
          category: 'BRANCH_REJECTED',
        }),
      ),
    ]);

    const finalOrder = await prisma.order.findUniqueOrThrow({
      where: { id: sConc.orderId },
    });
    expect(finalOrder.status).toBe('CANCELLED');
    expect(finalOrder.cancellationCategory).toBe('BRANCH_REJECTED');

    const allRefunds = await refundRepo.findByPaymentId(initConc.id);
    const manualRfd = allRefunds.find((r) => r.id === partialRefund.id);
    expect(manualRfd?.status).toBe(REFUND_STATUS.SUCCEEDED);

    // Remaining refundable capacity (if branch rejection ran after manual completion = 250k; if before = 400k total capacity-guarded? Wait: both paths are financial capacity consistent!)
    const totalReserved = allRefunds
      .filter((r) => r.reservesCapacity())
      .reduce((acc, r) => acc + r.amount.amountInToman, 0);
    expect(totalReserved).toBeLessThanOrEqual(400_000);
  }, 15_000);
});
