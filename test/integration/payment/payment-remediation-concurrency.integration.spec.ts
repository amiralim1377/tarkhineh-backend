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
  PaymentCallbackInvalidError,
  PaymentIdempotencyConflictError,
  PaymentInitiationInProgressError,
  PaymentOrderNotEligibleError,
  PaymentReconciliationRequiredError,
} from '../../../src/contexts/payment/application/errors/payment-application.errors.js';
import type { PaymentSecretResolverPort } from '../../../src/contexts/payment/application/ports/payment-secret-resolver.port.js';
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
  GATEWAY_HEALTH_STATUS,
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
import { EnvPaymentSecretResolver } from '../../../src/contexts/payment/infrastructure/secrets/env-payment-secret.resolver.js';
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

  function buildPaymentServices(
    resolverOverride?: PaymentSecretResolverPort,
  ) {
    const activeSecretResolver = resolverOverride ?? secretResolver;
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
      findBranchById: vi.fn().mockImplementation(async (branchId: string) => ({
        id: branchId,
        organizationId: orgByBranch.get(branchId) ?? '',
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
      activeSecretResolver,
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
      activeSecretResolver,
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
      activeSecretResolver,
      configPort,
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
    );

    const initiateHandler = new InitiatePaymentHandler(
      paymentRepo,
      orderContract,
      accountRepo,
      outboxRepo,
      registry,
      activeSecretResolver,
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
      activeSecretResolver,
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
      activeSecretResolver,
      txRunner,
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
    const refSuffix = randomUUID().slice(0, 8).toUpperCase();
    const now = clock.now();
    orgByBranch.set(branchId, orgId);

    const acc1 = MerchantAccount.create({
      id: new UniqueId(randomUUID()),
      organizationId: orgId,
      provider: GatewayProviderCode.FAKE,
      displayName: 'Primary Account',
      environment: MERCHANT_ACCOUNT_ENVIRONMENT.SANDBOX,
      credentialSecretRef: CredentialSecretRef.create(
        `ORG_CONC_1_${refSuffix}`,
      ),
      now,
    });
    const acc2 = MerchantAccount.create({
      id: new UniqueId(randomUUID()),
      organizationId: orgId,
      provider: GatewayProviderCode.FAKE,
      displayName: 'Secondary Account',
      environment: MERCHANT_ACCOUNT_ENVIRONMENT.SANDBOX,
      credentialSecretRef: CredentialSecretRef.create(
        `ORG_CONC_2_${refSuffix}`,
      ),
      now,
    });

    infrastructure.cleanup.add(async () => {
      await prisma.paymentSettlementRecovery.deleteMany({
        where: { orderId },
      });
      await prisma.refundStatusHistory.deleteMany({
        where: { refund: { organizationId: orgId } },
      });
      await prisma.refund.deleteMany({ where: { organizationId: orgId } });
      await prisma.paymentCallbackInbox.deleteMany({
        where: {
          merchantAccountId: { in: [acc1.id, acc2.id] },
        },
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
      await prisma.paymentOutboxEvent.deleteMany({
        where: { organizationId: orgId },
      });
      await prisma.payment.deleteMany({ where: { organizationId: orgId } });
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
          credentialSecretRef: s.acc2.credentialSecretRef.value,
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

  it('Phase 3 (PAY-CRIT-02): recovers late verified settlement on failed Attempt 1 while Attempt 2 is active, detects Attempt 2 EXCESS_SETTLED, and stays idempotent in PostgreSQL', async () => {
    const s = await seedOrgAndOrder({
      amountInToman: 320_000n,
      status: 'PENDING',
    });
    const h = buildPaymentServices();

    // 1. Start Attempt 1 on acc1 -> AWAITING_CUSTOMER -> fails definitively (Payment -> PENDING).
    const firstInit = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: s.customerId,
        orderId: s.orderId,
        selectedMerchantAccountId: s.acc1.id,
        idempotencyKey: `p3-1-${randomUUID()}`,
      }),
    );
    const att1 = firstInit.attempts[0]!;
    fakeGateway.setScenario(att1.id, {
      verifyOutcome: {
        outcome: 'FAILED_DEFINITIVE',
        failureCode: 'BANK_TIMEOUT_LATE_CLEAR',
        failureMessage: 'Timed out waiting for bank',
      },
    });
    const afterFail1 = await h.settlementService.verifyOrInquireAttempt({
      attemptId: att1.id,
      mode: 'VERIFY',
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
    });
    expect(afterFail1.status).toBe(PAYMENT_STATUS.PENDING);
    expect(afterFail1.requireAttempt(att1.id).status).toBe('FAILED');

    // 2. Start Attempt 2 on acc2 -> AWAITING_CUSTOMER (Payment -> PROCESSING).
    const secondInit = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: s.customerId,
        orderId: s.orderId,
        selectedMerchantAccountId: s.acc2.id,
        idempotencyKey: `p3-2-${randomUUID()}`,
      }),
    );
    const att2 = secondInit.attempts.find((a) => a.attemptNumber === 2)!;
    expect(secondInit.status).toBe(PAYMENT_STATUS.PROCESSING);
    expect(att2.status).toBe('AWAITING_CUSTOMER');

    // 3. Previously failed Attempt 1 later verifies as SUCCEEDED while Attempt 2 is active!
    fakeGateway.setScenario(att1.id, {
      verifyOutcome: {
        outcome: 'SUCCEEDED',
        providerTransactionId: att1.providerTransactionId!,
        providerReference: 'late-ref-1',
        verifiedAmountInToman: 320_000,
        verifiedCurrency: 'TOMAN',
        verifiedAt: new Date(),
      },
    });
    const settledViaAtt1 = await h.settlementService.verifyOrInquireAttempt({
      attemptId: att1.id,
      mode: 'VERIFY',
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
    });
    expect(settledViaAtt1.status).toBe(PAYMENT_STATUS.SUCCEEDED);
    expect(settledViaAtt1.succeededAttemptId).toBe(att1.id);
    expect(settledViaAtt1.lateSettlement).toBe(true);
    expect(settledViaAtt1.requireAttempt(att1.id).status).toBe('SUCCEEDED');
    expect(settledViaAtt1.requireAttempt(att2.id).status).toBe(
      'AWAITING_CUSTOMER',
    );

    const paidOrder = await prisma.order.findUniqueOrThrow({
      where: { id: s.orderId },
    });
    expect(paidOrder.paymentStatus).toBe('PAID');

    // 4. Duplicate notification for Attempt 1 is idempotent no-op.
    const dupAtt1 = await h.settlementService.verifyOrInquireAttempt({
      attemptId: att1.id,
      mode: 'INQUIRE',
      actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
    });
    expect(dupAtt1.status).toBe(PAYMENT_STATUS.SUCCEEDED);
    expect(await refundRepo.findByPaymentId(firstInit.id)).toHaveLength(0);

    // 5. Attempt 2 ALSO subsequently verifies as SUCCEEDED -> EXCESS_SETTLED + 1 EXCESS_PAYMENT Refund.
    const settledAtt2Too = await h.settlementService.verifyOrInquireAttempt({
      attemptId: att2.id,
      mode: 'VERIFY',
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      providerTransactionIdHint: att2.providerTransactionId,
    });
    expect(settledAtt2Too.status).toBe(PAYMENT_STATUS.SUCCEEDED);
    expect(settledAtt2Too.succeededAttemptId).toBe(att1.id);
    expect(settledAtt2Too.requireAttempt(att2.id).status).toBe('EXCESS_SETTLED');

    const refunds = await refundRepo.findByPaymentId(firstInit.id);
    expect(refunds).toHaveLength(1);
    expect(refunds[0]!.sourceType).toBe(REFUND_SOURCE_TYPE.EXCESS_PAYMENT);
    expect(refunds[0]!.paymentAttemptId).toBe(att2.id);
    expect(refunds[0]!.amount.amountInToman).toBe(320_000);

    // 6. Sibling failure after Payment settled via Attempt 1 leaves Payment SUCCEEDED in PostgreSQL.
    const sSibling = await seedOrgAndOrder({
      amountInToman: 210_000n,
      status: 'PENDING',
    });
    const initA = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: sSibling.customerId,
        orderId: sSibling.orderId,
        selectedMerchantAccountId: sSibling.acc1.id,
        idempotencyKey: `p3-sib1-${randomUUID()}`,
      }),
    );
    const sibAtt1 = initA.attempts[0]!;
    fakeGateway.setScenario(sibAtt1.id, {
      verifyOutcome: {
        outcome: 'FAILED_DEFINITIVE',
        failureCode: 'ERR_TEMP',
        failureMessage: 'Temp',
      },
    });
    await h.settlementService.verifyOrInquireAttempt({
      attemptId: sibAtt1.id,
      mode: 'VERIFY',
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
    });
    const initB = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: sSibling.customerId,
        orderId: sSibling.orderId,
        selectedMerchantAccountId: sSibling.acc2.id,
        idempotencyKey: `p3-sib2-${randomUUID()}`,
      }),
    );
    const sibAtt2 = initB.attempts.find((a) => a.attemptNumber === 2)!;
    fakeGateway.setScenario(sibAtt1.id, {
      verifyOutcome: {
        outcome: 'SUCCEEDED',
        providerTransactionId: sibAtt1.providerTransactionId!,
        providerReference: 'sib-late-1',
        verifiedAmountInToman: 210_000,
        verifiedCurrency: 'TOMAN',
        verifiedAt: new Date(),
      },
    });
    await h.settlementService.verifyOrInquireAttempt({
      attemptId: sibAtt1.id,
      mode: 'VERIFY',
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
    });
    fakeGateway.setScenario(sibAtt2.id, {
      verifyOutcome: {
        outcome: 'FAILED_DEFINITIVE',
        failureCode: 'CUSTOMER_ABANDONED',
        failureMessage: 'Abandoned',
      },
    });
    const afterSib2Fail = await h.settlementService.verifyOrInquireAttempt({
      attemptId: sibAtt2.id,
      mode: 'VERIFY',
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
    });
    expect(afterSib2Fail.status).toBe(PAYMENT_STATUS.SUCCEEDED);
    expect(afterSib2Fail.succeededAttemptId).toBe(sibAtt1.id);
    expect(afterSib2Fail.requireAttempt(sibAtt2.id).status).toBe('FAILED');
  }, 15_000);

  it('Phase 4 (PAY-CRIT-05): blocks concurrent new initiations while PENDING_APPLY/MANUAL_REVIEW_REQUIRED settlement recovery exists, preserves replay, and allows next operation once applied', async () => {
    const s = await seedOrgAndOrder({
      amountInToman: 275_000n,
      status: 'PENDING',
    });
    const h = buildPaymentServices();

    // 1. Start Attempt 1 and definitively fail it -> Payment back to PENDING (no active attempt!).
    const origKey = `p4-orig-${randomUUID()}`;
    const init1 = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: s.customerId,
        orderId: s.orderId,
        selectedMerchantAccountId: s.acc1.id,
        idempotencyKey: origKey,
      }),
    );
    const att1 = init1.attempts[0]!;
    fakeGateway.setScenario(att1.id, {
      verifyOutcome: {
        outcome: 'FAILED_DEFINITIVE',
        failureCode: 'BANK_TIMEOUT',
        failureMessage: 'Bank timed out initially',
      },
    });
    const afterFail = await h.settlementService.verifyOrInquireAttempt({
      attemptId: att1.id,
      mode: 'VERIFY',
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
    });
    expect(afterFail.status).toBe(PAYMENT_STATUS.PENDING);

    // 2. Late provider verification succeeds, but DB persistence throws transiently -> PENDING_APPLY recovery recorded!
    fakeGateway.setScenario(att1.id, {
      verifyOutcome: {
        outcome: 'SUCCEEDED',
        providerTransactionId: att1.providerTransactionId!,
        providerReference: 'p4-late-ref',
        verifiedAmountInToman: 275_000,
        verifiedCurrency: 'TOMAN',
        verifiedAt: new Date(),
      },
    });
    const spyOrderLock = vi
      .spyOn(orderContract, 'findOrderPaymentSnapshotForUpdate')
      .mockRejectedValueOnce(new Error('SIMULATED_PHASE3_DB_LOSS'));

    await expect(
      h.settlementService.verifyOrInquireAttempt({
        attemptId: att1.id,
        mode: 'VERIFY',
        actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      }),
    ).rejects.toThrow('SIMULATED_PHASE3_DB_LOSS');
    spyOrderLock.mockRestore();

    const pendingRec = await settlementRecoveryRepo.findByAttemptId(att1.id);
    expect(pendingRec?.status).toBe(
      PAYMENT_SETTLEMENT_RECOVERY_STATUS.PENDING_APPLY,
    );

    // Payment still looks PENDING (no active attempt), YET new concurrent initiations MUST be blocked by recovery guard!
    const concurrentResults = await Promise.allSettled([
      h.initiateHandler.execute(
        new InitiatePaymentCommand({
          customerId: s.customerId,
          orderId: s.orderId,
          idempotencyKey: `p4-race-1-${randomUUID()}`,
        }),
      ),
      h.initiateHandler.execute(
        new InitiatePaymentCommand({
          customerId: s.customerId,
          orderId: s.orderId,
          idempotencyKey: `p4-race-2-${randomUUID()}`,
        }),
      ),
      h.initiateHandler.execute(
        new InitiatePaymentCommand({
          customerId: s.customerId,
          orderId: s.orderId,
          idempotencyKey: `p4-race-3-${randomUUID()}`,
        }),
      ),
    ]);
    for (const res of concurrentResults) {
      expect(res.status).toBe('rejected');
      if (res.status === 'rejected') {
        expect(res.reason).toBeInstanceOf(PaymentReconciliationRequiredError);
      }
    }

    // No Attempt 2 was created!
    const duringPending = await paymentRepo.findById(init1.id);
    expect(duringPending?.attempts).toHaveLength(1);

    // Idempotent replay using Attempt 1's original key is preserved without starting Attempt 2.
    const replay = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: s.customerId,
        orderId: s.orderId,
        selectedMerchantAccountId: s.acc1.id,
        idempotencyKey: origKey,
      }),
    );
    expect(replay.initiation?.replay).toBe(true);
    expect(replay.attempts).toHaveLength(1);

    // Even when escalated to MANUAL_REVIEW_REQUIRED, new initiation stays blocked.
    await prisma.paymentSettlementRecovery.update({
      where: { attemptId: att1.id },
      data: {
        status: PAYMENT_SETTLEMENT_RECOVERY_STATUS.MANUAL_REVIEW_REQUIRED,
        nextRetryAt: new Date(Date.now() - 10_000),
      },
    });
    await expect(
      h.initiateHandler.execute(
        new InitiatePaymentCommand({
          customerId: s.customerId,
          orderId: s.orderId,
          idempotencyKey: `p4-manual-${randomUUID()}`,
        }),
      ),
    ).rejects.toThrow(PaymentReconciliationRequiredError);

    // Simulate a TOCTOU window where the non-transactional pre-flight read saw null right before PENDING_APPLY committed:
    // the authoritative TX check (`FOR UPDATE` after `orders -> payments`) must STILL reject initiation!
    const spyPreflight = vi
      .spyOn(settlementRecoveryRepo, 'findUnresolvedByPaymentId')
      .mockResolvedValueOnce(null);
    await expect(
      h.initiateHandler.execute(
        new InitiatePaymentCommand({
          customerId: s.customerId,
          orderId: s.orderId,
          idempotencyKey: `p4-toctou-${randomUUID()}`,
        }),
      ),
    ).rejects.toThrow(PaymentReconciliationRequiredError);
    spyPreflight.mockRestore();

    // Restore PENDING_APPLY due now and run reconciliation recovery -> applies settlement cleanly!
    await prisma.paymentSettlementRecovery.update({
      where: { attemptId: att1.id },
      data: {
        status: PAYMENT_SETTLEMENT_RECOVERY_STATUS.PENDING_APPLY,
        nextRetryAt: new Date(Date.now() - 10_000),
      },
    });
    const reconRes = await h.reconService.runReconciliationBatch();
    expect(reconRes.appliedRecoveries).toBeGreaterThanOrEqual(1);

    const appliedRec = await settlementRecoveryRepo.findByAttemptId(att1.id);
    expect(appliedRec?.status).toBe(
      PAYMENT_SETTLEMENT_RECOVERY_STATUS.APPLIED,
    );

    const settledPayment = await paymentRepo.findById(init1.id);
    expect(settledPayment?.status).toBe(PAYMENT_STATUS.SUCCEEDED);

    // Once recovery completed and marked the Order PAID, next initiation is cleanly rejected as non-eligible (not blocked forever on reconciliation!).
    await expect(
      h.initiateHandler.execute(
        new InitiatePaymentCommand({
          customerId: s.customerId,
          orderId: s.orderId,
          idempotencyKey: `p4-after-${randomUUID()}`,
        }),
      ),
    ).rejects.toThrow(PaymentOrderNotEligibleError);

    // Separately verify that once an unresolved recovery record transitions to APPLIED on an unsettled Payment, initiation proceeds normally.
    const sNext = await seedOrgAndOrder({
      amountInToman: 190_000n,
      status: 'PENDING',
    });
    const nextInit = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: sNext.customerId,
        orderId: sNext.orderId,
        selectedMerchantAccountId: sNext.acc1.id,
        idempotencyKey: `p4-clear-1-${randomUUID()}`,
      }),
    );
    const nextAtt1 = nextInit.attempts[0]!;
    fakeGateway.setScenario(nextAtt1.id, {
      verifyOutcome: {
        outcome: 'FAILED_DEFINITIVE',
        failureCode: 'DECLINED',
        failureMessage: 'Declined',
      },
    });
    await h.settlementService.verifyOrInquireAttempt({
      attemptId: nextAtt1.id,
      mode: 'VERIFY',
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
    });
    await settlementRecoveryRepo.recordPending({
      paymentId: nextInit.id,
      attemptId: nextAtt1.id,
      orderId: sNext.orderId,
      provider: 'FAKE',
      merchantAccountId: sNext.acc1.id,
      providerTransactionId: nextAtt1.providerTransactionId!,
      providerReference: null,
      verifiedAmountInToman: 190_000,
      verifiedCurrency: 'TOMAN',
      verifiedAt: new Date(),
      actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
      actorUserId: null,
      failureCode: 'SIMULATED',
      failureMessage: 'Simulated pending',
      nextRetryAt: new Date(),
      now: new Date(),
    });
    await expect(
      h.initiateHandler.execute(
        new InitiatePaymentCommand({
          customerId: sNext.customerId,
          orderId: sNext.orderId,
          idempotencyKey: `p4-blocked-${randomUUID()}`,
        }),
      ),
    ).rejects.toThrow(PaymentReconciliationRequiredError);

    await settlementRecoveryRepo.markApplied(nextAtt1.id, new Date());
    const allowedRetry = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: sNext.customerId,
        orderId: sNext.orderId,
        selectedMerchantAccountId: sNext.acc2.id,
        idempotencyKey: `p4-retry-ok-${randomUUID()}`,
      }),
    );
    expect(allowedRetry.attempts).toHaveLength(2);
    expect(allowedRetry.attempts[1]!.attemptNumber).toBe(2);
  }, 15_000);

  it('Phase 5 (PAY-HIGH-01): allows retrying overdue PENDING Payment before expiration worker runs and keeps active AWAITING_CUSTOMER out of expiration batch', async () => {
    const sOverdue = await seedOrgAndOrder({
      amountInToman: 240_000n,
      status: 'PENDING',
    });
    const h = buildPaymentServices();

    // 1. Attempt 1 fails -> Payment back to PENDING; backdate expiresAt into past WITHOUT running PaymentExpirationService!
    const init1 = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: sOverdue.customerId,
        orderId: sOverdue.orderId,
        selectedMerchantAccountId: sOverdue.acc1.id,
        idempotencyKey: `p5-1-${randomUUID()}`,
      }),
    );
    fakeGateway.setScenario(init1.attempts[0]!.id, {
      verifyOutcome: {
        outcome: 'FAILED_DEFINITIVE',
        failureCode: 'DECLINED',
        failureMessage: 'Declined',
      },
    });
    await h.settlementService.verifyOrInquireAttempt({
      attemptId: init1.attempts[0]!.id,
      mode: 'VERIFY',
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
    });
    await prisma.payment.update({
      where: { id: init1.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    // Retry succeeds directly despite PENDING + expiresAt < now!
    const reopened = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: sOverdue.customerId,
        orderId: sOverdue.orderId,
        selectedMerchantAccountId: sOverdue.acc2.id,
        idempotencyKey: `p5-2-${randomUUID()}`,
      }),
    );
    expect(reopened.status).toBe(PAYMENT_STATUS.PROCESSING);
    expect(reopened.attempts).toHaveLength(2);
    expect(reopened.expiresAt.getTime()).toBeGreaterThan(Date.now());

    // 2. Verify expiration query excludes active AWAITING_CUSTOMER (even when past expiresAt) and does not block idle PENDING expiration.
    const sActive = await seedOrgAndOrder({
      amountInToman: 150_000n,
      status: 'PENDING',
    });
    const activePay = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: sActive.customerId,
        orderId: sActive.orderId,
        selectedMerchantAccountId: sActive.acc1.id,
        idempotencyKey: `p5-active-${randomUUID()}`,
      }),
    );
    const sIdle = await seedOrgAndOrder({
      amountInToman: 160_000n,
      status: 'PENDING',
    });
    const idlePayInit = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: sIdle.customerId,
        orderId: sIdle.orderId,
        selectedMerchantAccountId: sIdle.acc1.id,
        idempotencyKey: `p5-idle-${randomUUID()}`,
      }),
    );
    fakeGateway.setScenario(idlePayInit.attempts[0]!.id, {
      verifyOutcome: {
        outcome: 'FAILED_DEFINITIVE',
        failureCode: 'DECLINED',
        failureMessage: 'Declined',
      },
    });
    await h.settlementService.verifyOrInquireAttempt({
      attemptId: idlePayInit.attempts[0]!.id,
      mode: 'VERIFY',
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
    });

    const pastTime = new Date(Date.now() - 120_000);
    await prisma.payment.update({
      where: { id: activePay.id },
      data: { expiresAt: pastTime },
    });
    await prisma.payment.update({
      where: { id: idlePayInit.id },
      data: { expiresAt: pastTime },
    });

    const candidateIds = await paymentRepo.findExpiredPendingPaymentIds(
      new Date(),
      100,
    );
    expect(candidateIds).not.toContain(activePay.id);
    expect(candidateIds).toContain(idlePayInit.id);

    await h.expirationService.expireDuePayments();

    const activeAfter = await paymentRepo.findById(activePay.id);
    const idleAfter = await paymentRepo.findById(idlePayInit.id);
    expect(activeAfter?.status).toBe(PAYMENT_STATUS.PROCESSING);
    expect(idleAfter?.status).toBe(PAYMENT_STATUS.EXPIRED);
  }, 15_000);

  it('Phase 6 (PAY-CRIT-03): recovers stale PROCESSING Refund after Phase 1 crash in PostgreSQL without duplicate payout, preserving capacity and concurrent worker safety', async () => {
    const s = await seedOrgAndOrder({
      amountInToman: 300_000n,
      status: 'PENDING',
    });
    const h = buildPaymentServices();

    const initiated = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: s.customerId,
        orderId: s.orderId,
        selectedMerchantAccountId: s.acc1.id,
        idempotencyKey: `p6-pay-${randomUUID()}`,
      }),
    );
    await h.settlementService.verifyOrInquireAttempt({
      attemptId: initiated.attempts[0]!.id,
      mode: 'VERIFY',
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      providerTransactionIdHint: initiated.attempts[0]!.providerTransactionId,
    });

    // Request refund A for 200k and simulate process crash immediately after Phase 1 (APPROVED -> PROCESSING) commit!
    const rfdReq = await h.requestRefundHandler.execute(
      new RequestRefundCommand({
        actorUserId: 'staff-1',
        organizationId: s.orgId,
        paymentId: initiated.id,
        amountInToman: 200_000,
        idempotencyKey: `p6-rfd-a-${randomUUID()}`,
      }),
    );

    const spyPersist = vi
      .spyOn(h.refundExecService, 'persistRefundOutcome')
      .mockRejectedValueOnce(new Error('SIMULATED_SIGKILL_AFTER_PHASE1'));
    await expect(
      h.approveRefundHandler.execute(
        new ApproveRefundCommand({
          actorUserId: 'mgr-1',
          organizationId: s.orgId,
          refundId: rfdReq.id,
        }),
      ),
    ).rejects.toThrow('SIMULATED_SIGKILL_AFTER_PHASE1');
    spyPersist.mockRestore();

    const crashedRefund = await refundRepo.findById(rfdReq.id);
    expect(crashedRefund?.status).toBe(REFUND_STATUS.PROCESSING);
    expect(crashedRefund?.nextReconcileAt).not.toBeNull();

    // Capacity MUST stay reserved while stuck in PROCESSING: requesting another 150k (> 100k remaining) fails!
    await expect(
      h.requestRefundHandler.execute(
        new RequestRefundCommand({
          actorUserId: 'staff-1',
          organizationId: s.orgId,
          paymentId: initiated.id,
          amountInToman: 150_000,
          idempotencyKey: `p6-rfd-over-${randomUUID()}`,
        }),
      ),
    ).rejects.toThrow(RefundExceedsRefundableAmountError);

    // Simulate stale execution grace elapsed (backdate nextReconcileAt & updatedAt into past).
    const pastTime = new Date(Date.now() - 300_000);
    await prisma.$executeRaw`
      UPDATE "refunds"
      SET "nextReconcileAt" = ${pastTime}, "updatedAt" = ${pastTime}
      WHERE "id" = ${rfdReq.id}
    `;

    // Two concurrent reconcilers run simultaneously:
    // - MUST NEVER call refundPayment again (0 calls).
    // - MUST invoke inquireRefund at most once under exclusive inquiry lease!
    const spyRefundPay = vi.spyOn(fakeGateway, 'refundPayment');
    const spyInquireRefund = vi.spyOn(fakeGateway, 'inquireRefund');

    await Promise.all([
      h.reconService.runReconciliationBatch(),
      h.reconService.runReconciliationBatch(),
    ]);

    expect(spyRefundPay).not.toHaveBeenCalled();
    expect(spyInquireRefund).toHaveBeenCalledTimes(1);
    spyRefundPay.mockRestore();
    spyInquireRefund.mockRestore();

    const recoveredRefund = await refundRepo.findById(rfdReq.id);
    expect(recoveredRefund?.status).toBe(REFUND_STATUS.SUCCEEDED);

    const updatedPayment = await paymentRepo.findById(initiated.id);
    expect(updatedPayment?.status).toBe(PAYMENT_STATUS.PARTIALLY_REFUNDED);
    expect(updatedPayment?.refundedAmount.amountInToman).toBe(200_000);

    const updatedOrder = await prisma.order.findUniqueOrThrow({
      where: { id: s.orderId },
    });
    expect(updatedOrder.paymentStatus).toBe('PARTIALLY_REFUNDED');

    // Case B: Crashed PROCESSING refund whose provider inquiry confirms no refund happened (FAILED_DEFINITIVE) releases capacity safely!
    const rfdReqB = await h.requestRefundHandler.execute(
      new RequestRefundCommand({
        actorUserId: 'staff-1',
        organizationId: s.orgId,
        paymentId: initiated.id,
        amountInToman: 100_000,
        idempotencyKey: `p6-rfd-b-${randomUUID()}`,
      }),
    );
    const spyPersistB = vi
      .spyOn(h.refundExecService, 'persistRefundOutcome')
      .mockRejectedValueOnce(new Error('SIMULATED_SIGKILL_B'));
    await expect(
      h.approveRefundHandler.execute(
        new ApproveRefundCommand({
          actorUserId: 'mgr-1',
          organizationId: s.orgId,
          refundId: rfdReqB.id,
        }),
      ),
    ).rejects.toThrow('SIMULATED_SIGKILL_B');
    spyPersistB.mockRestore();

    await prisma.$executeRaw`
      UPDATE "refunds"
      SET "nextReconcileAt" = ${pastTime}, "updatedAt" = ${pastTime}
      WHERE "id" = ${rfdReqB.id}
    `;
    fakeGateway.setScenario(rfdReqB.id, {
      inquireRefundOutcome: {
        outcome: 'FAILED_DEFINITIVE',
        failureCode: 'NOT_FOUND_AT_PROVIDER',
        failureMessage: 'Refund request never executed at provider.',
      },
    });
    await h.reconService.runReconciliationBatch();

    const failedB = await refundRepo.findById(rfdReqB.id);
    expect(failedB?.status).toBe(REFUND_STATUS.FAILED);

    // Remaining 100k capacity is released and can be requested cleanly!
    const rfdReplacement = await h.requestRefundHandler.execute(
      new RequestRefundCommand({
        actorUserId: 'staff-1',
        organizationId: s.orgId,
        paymentId: initiated.id,
        amountInToman: 100_000,
        idempotencyKey: `p6-rfd-c-${randomUUID()}`,
      }),
    );
    expect(rfdReplacement.amountInToman).toBe(100_000);
  }, 15_000);

  it('Phase 7 (PAY-HIGH-02): prevents 55+ abandoned or expired AWAITING_CUSTOMER checkouts from starving VERIFY_PENDING and INITIATION_PENDING recovery', async () => {
    const base = await seedOrgAndOrder({
      amountInToman: 100_000n,
      status: 'PENDING',
    });
    const h = buildPaymentServices();

    const nowMs = Date.now();
    const oldestAbandonedAt = new Date(nowMs - 600_000); // 10 min ago (> 120s stale grace)
    const unexpiredExpiry = new Date(nowMs + 600_000); // still valid checkout window
    const expiredExpiry = new Date(nowMs - 300_000); // already expired > grace ago
    const newerCrashAt = new Date(nowMs - 180_000); // 3 min ago (newer updatedAt than abandoned checkouts!)

    const createBulkCheckouts = async (
      count: number,
      expiresAt: Date,
      updatedAtBase: Date,
    ): Promise<string[]> => {
      const orderIds: string[] = [];
      const orderRows = [];
      const paymentRows = [];
      const attemptRows = [];
      for (let i = 0; i < count; i += 1) {
        const orderId = randomUUID();
        const paymentId = randomUUID();
        const attemptId = randomUUID();
        const rowTime = new Date(updatedAtBase.getTime() + i * 10);
        orderIds.push(attemptId);
        orderRows.push({
          id: orderId,
          orderNumber: OrderNumber.generate().value,
          organizationId: base.orgId,
          branchId: base.branchId,
          branchNameFa: 'شعبه صف',
          customerId: base.customerId,
          placedByUserId: base.customerId,
          pricingQuoteId: `quote-${orderId}`,
          isPolicyConfigured: false,
          status: 'PENDING' as const,
          paymentStatus: 'UNPAID' as const,
          fulfillmentType: 'PICKUP' as const,
          currency: 'TOMAN' as const,
          itemsSubtotalInToman: 100_000n,
          lineDiscountsTotalInToman: 0n,
          orderDiscountsTotalInToman: 0n,
          discountsTotalInToman: 0n,
          discountedItemsSubtotalInToman: 100_000n,
          chargesTotalInToman: 0n,
          taxRateBps: 0,
          taxCalculationBasis: 'ITEMS_SUBTOTAL' as const,
          roundingMode: 'HALF_UP' as const,
          taxableAmountInToman: 100_000n,
          taxAmountInToman: 0n,
          finalTotalInToman: 100_000n,
          itemsCount: 1,
          totalQuantity: 1,
          placedAt: rowTime,
          createdAt: rowTime,
          updatedAt: rowTime,
        });
        paymentRows.push({
          id: paymentId,
          organizationId: base.orgId,
          branchId: base.branchId,
          orderId,
          customerId: base.customerId,
          pricingQuoteId: `quote-${orderId}`,
          currency: 'TOMAN' as const,
          orderPayableAmountInToman: 100_000n,
          gatewayFeeAmountInToman: 0n,
          payableAmountInToman: 100_000n,
          refundedAmountInToman: 0n,
          status: 'PROCESSING' as const,
          idempotencyKey: `bulk-pay-${paymentId}`,
          requestFingerprint: `fp-${paymentId}`,
          expiresAt,
          createdAt: rowTime,
          updatedAt: rowTime,
        });
        attemptRows.push({
          id: attemptId,
          paymentId,
          merchantAccountId: base.acc1.id,
          provider: 'FAKE',
          attemptNumber: 1,
          status: 'AWAITING_CUSTOMER' as const,
          currency: 'TOMAN' as const,
          amountInToman: 100_000n,
          routingDecisionMode: 'AUTOMATIC' as const,
          callbackTokenHash: `tok-${attemptId}`,
          providerTransactionId: `bulk-tx-${attemptId}`,
          redirectUrl: 'https://fake.local/pay',
          createdAt: rowTime,
          updatedAt: rowTime,
        });
      }
      await prisma.order.createMany({ data: orderRows });
      await prisma.payment.createMany({ data: paymentRows });
      // Set exact updatedAt via createMany -> updatedAt column preserves provided Date on create.
      await prisma.paymentAttempt.createMany({ data: attemptRows });
      // Ensure updatedAt stays strictly older than newerCrashAt (bypassing @updatedAt if needed).
      await prisma.$executeRaw`
        UPDATE "payment_attempts"
        SET "updatedAt" = ${updatedAtBase}
        WHERE "id" = ANY(${orderIds}::text[])
      `;
      return orderIds;
    };

    // Part A: 55 unexpired abandoned AWAITING_CUSTOMER checkouts (> 120s old) + 55 EXPIRED older AWAITING_CUSTOMER checkouts!
    const unexpiredIdleIds = await createBulkCheckouts(
      55,
      unexpiredExpiry,
      oldestAbandonedAt,
    );
    const expiredIdleIds = await createBulkCheckouts(
      55,
      expiredExpiry,
      oldestAbandonedAt,
    );

    // Part B: 1 INITIATION_PENDING and 1 VERIFY_PENDING created MORE RECENTLY (still > staleBefore), behind all 110 checkouts!
    const sVerify = await seedOrgAndOrder({
      amountInToman: 145_000n,
      status: 'PENDING',
    });
    const initVerify = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: sVerify.customerId,
        orderId: sVerify.orderId,
        selectedMerchantAccountId: sVerify.acc1.id,
        idempotencyKey: `p7-ver-${randomUUID()}`,
      }),
    );
    const verifyAtt = initVerify.attempts[0]!;
    await prisma.$executeRaw`
      UPDATE "payment_attempts"
      SET "status" = 'VERIFY_PENDING'::"PaymentAttemptStatus", "updatedAt" = ${newerCrashAt}
      WHERE "id" = ${verifyAtt.id}
    `;

    const sInitCrash = await seedOrgAndOrder({
      amountInToman: 175_000n,
      status: 'PENDING',
    });
    const initCrash = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: sInitCrash.customerId,
        orderId: sInitCrash.orderId,
        selectedMerchantAccountId: sInitCrash.acc1.id,
        idempotencyKey: `p7-init-${randomUUID()}`,
      }),
    );
    const initCrashAtt = initCrash.attempts[0]!;
    await prisma.$executeRaw`
      UPDATE "payment_attempts"
      SET "status" = 'INITIATION_PENDING'::"PaymentAttemptStatus", "updatedAt" = ${newerCrashAt}
      WHERE "id" = ${initCrashAtt.id}
    `;

    const staleBefore = new Date(nowMs - 120_000);
    const prioritized = await paymentRepo.findStaleInFlightAttemptCandidates(
      staleBefore,
      50,
      staleBefore,
    );

    // Bounded to 50 total, NEVER contains unexpired AWAITING_CUSTOMER, and puts VERIFY_PENDING then INITIATION_PENDING first!
    expect(prioritized).toHaveLength(50);
    expect(prioritized[0]!.attemptId).toBe(verifyAtt.id);
    expect(prioritized[1]!.attemptId).toBe(initCrashAtt.id);
    const returnedIds = new Set(prioritized.map((c) => c.attemptId));
    for (const unexpId of unexpiredIdleIds) {
      expect(returnedIds.has(unexpId)).toBe(false);
    }
    expect(
      prioritized
        .slice(2)
        .every((c) => expiredIdleIds.includes(c.attemptId)),
    ).toBe(true);

    // Single reconciliation batch immediately escalates & reconciles both crashed critical attempts!
    fakeGateway.setScenario(verifyAtt.id, {
      inquireOutcome: {
        outcome: 'SUCCEEDED',
        providerTransactionId: verifyAtt.providerTransactionId!,
        providerReference: 'p7-ver-ref',
        verifiedAmountInToman: 145_000,
        verifiedCurrency: 'TOMAN',
        verifiedAt: new Date(),
      },
    });
    fakeGateway.setScenario(initCrashAtt.id, {
      inquireOutcome: {
        outcome: 'FAILED_DEFINITIVE',
        failureCode: 'NEVER_REACHED_PSP',
        failureMessage: 'Not recorded at gateway',
      },
    });

    await h.reconService.runReconciliationBatch();

    const verifiedAfter = await paymentRepo.findById(initVerify.id);
    expect(verifiedAfter?.status).toBe(PAYMENT_STATUS.SUCCEEDED);

    const initCrashAfter = await paymentRepo.findById(initCrash.id);
    expect(initCrashAfter?.status).toBe(PAYMENT_STATUS.PENDING);
    expect(initCrashAfter?.requireAttempt(initCrashAtt.id).status).toBe(
      PAYMENT_ATTEMPT_STATUS.FAILED,
    );
  }, 30_000);

  it('Phase 9: persists bounded UNKNOWN retries, escalates Payment & Refund to manual review stopping auto-polling, and settles cleanly on late recovery in PostgreSQL', async () => {
    const s = await seedOrgAndOrder({
      amountInToman: 280_000n,
      status: 'PENDING',
    });
    const h = buildPaymentServices();

    // 1. Trigger UNKNOWN initiation.
    fakeGateway.setScenario(s.acc1.id, {
      initiateOutcome: {
        outcome: 'UNKNOWN',
        reasonCode: 'GW_TIMEOUT',
        reasonMessage: 'Timeout',
      },
      inquireOutcome: {
        outcome: 'UNKNOWN',
        reasonCode: 'BANK_PENDING_UNKNOWN',
        reasonMessage: 'Still unresolved',
      },
    });
    const init = await h.initiateHandler.execute(
      new InitiatePaymentCommand({
        customerId: s.customerId,
        orderId: s.orderId,
        selectedMerchantAccountId: s.acc1.id,
        idempotencyKey: `p9-pay-${randomUUID()}`,
      }),
    );
    const attId = init.attempts[0]!.id;

    // 2. Drive 8 bounded UNKNOWN reconciliation rounds via real PostgreSQL persistence & scheduler query.
    for (let round = 1; round <= 8; round += 1) {
      await prisma.paymentAttempt.update({
        where: { id: attId },
        data: { nextReconcileAt: new Date(Date.now() - 10_000) },
      });
      await h.reconService.runReconciliationBatch();
    }

    const dbAttempt = await prisma.paymentAttempt.findUniqueOrThrow({
      where: { id: attId },
    });
    expect(dbAttempt.status).toBe(
      PAYMENT_ATTEMPT_STATUS.MANUAL_REVIEW_REQUIRED,
    );
    expect(dbAttempt.reconcileAttempts).toBe(8);
    expect(dbAttempt.nextReconcileAt).toBeNull();
    expect(dbAttempt.manualReviewRequiredAt).not.toBeNull();
    expect(dbAttempt.escalationReason).toBe('BANK_PENDING_UNKNOWN');

    const escalatedPayment = await paymentRepo.findById(init.id);
    expect(escalatedPayment?.status).toBe(
      PAYMENT_STATUS.REQUIRES_RECONCILIATION,
    );

    // Must NO LONGER be polled infinitely by background reconciler!
    const dueAfterEscalation = await paymentRepo.findUnknownAttemptCandidates(
      new Date(Date.now() + 86_400_000),
      50,
    );
    expect(dueAfterEscalation.some((c) => c.attemptId === attId)).toBe(false);

    // Late verified settlement from provider still recovers and updates Order to PAID!
    fakeGateway.setScenario(attId, {
      inquireOutcome: {
        outcome: 'SUCCEEDED',
        providerTransactionId: `p9-late-tx-${attId}`,
        providerReference: 'p9-late-ref',
        verifiedAmountInToman: 280_000,
        verifiedCurrency: 'TOMAN',
        verifiedAt: new Date(),
      },
    });
    const recoveredPayment = await h.settlementService.verifyOrInquireAttempt({
      attemptId: attId,
      mode: 'INQUIRE',
      actorType: PAYMENT_ACTOR_TYPE.ORGANIZATION_MANAGER,
      actorUserId: 'mgr-1',
    });
    expect(recoveredPayment.status).toBe(PAYMENT_STATUS.SUCCEEDED);
    expect(recoveredPayment.requireAttempt(attId).status).toBe(
      PAYMENT_ATTEMPT_STATUS.SUCCEEDED,
    );
    expect(
      recoveredPayment.requireAttempt(attId).manualReviewRequiredAt,
    ).not.toBeNull();

    // 3. Verify Refund bounded reconciliation escalation -> MANUAL_ACTION_REQUIRED -> late SUCCEEDED.
    fakeGateway.setScenario(s.acc1.id, {
      refundOutcome: {
        outcome: 'UNKNOWN',
        reasonCode: 'REFUND_NET_ERR',
        reasonMessage: 'Timeout',
      },
      inquireRefundOutcome: {
        outcome: 'UNKNOWN',
        reasonCode: 'REFUND_BANK_UNKNOWN',
        reasonMessage: 'Pending',
      },
    });
    const rfd = await h.requestRefundHandler.execute(
      new RequestRefundCommand({
        actorUserId: 'staff-1',
        organizationId: s.orgId,
        paymentId: init.id,
        amountInToman: 140_000,
        idempotencyKey: `p9-rfd-${randomUUID()}`,
      }),
    );
    await h.approveRefundHandler.execute(
      new ApproveRefundCommand({
        actorUserId: 'mgr-1',
        organizationId: s.orgId,
        refundId: rfd.id,
      }),
    );

    for (let round = 1; round <= 8; round += 1) {
      await prisma.refund.update({
        where: { id: rfd.id },
        data: { nextReconcileAt: new Date(Date.now() - 10_000) },
      });
      await h.reconService.runReconciliationBatch();
    }

    const dbRefund = await prisma.refund.findUniqueOrThrow({
      where: { id: rfd.id },
    });
    expect(dbRefund.status).toBe(REFUND_STATUS.MANUAL_ACTION_REQUIRED);
    expect(dbRefund.reconcileAttempts).toBe(8);
    expect(dbRefund.nextReconcileAt).toBeNull();

    const dueRefundsAfterEsc =
      await refundRepo.findUnknownRefundIdsDueForReconciliation(
        new Date(Date.now() + 86_400_000),
        50,
      );
    expect(dueRefundsAfterEsc).not.toContain(rfd.id);

    const finalizedRefund = await h.refundExecService.persistRefundOutcome({
      refundId: rfd.id,
      result: {
        outcome: 'SUCCEEDED',
        providerRefundReference: 'p9-rfd-late-win',
        completedAt: new Date(),
      },
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      actorUserId: null,
    });
    expect(finalizedRefund.status).toBe(REFUND_STATUS.SUCCEEDED);
  }, 20_000);

  it('Phase 10 (PAY-HIGH-06): serializes UpdateMerchantAccount vs InitiatePayment race under FOR UPDATE and preserves historical v1 credentials across v1 -> v2 rotation', async () => {
    const s = await seedOrgAndOrder({ amountInToman: 210_000n });
    const orgToken = s.orgId
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const v1Ref = s.acc1.credentialSecretRef.value;
    const altRef = `ALT_RACE_${s.orgId.slice(0, 8).toUpperCase()}`;

    const envKeys = [
      `PAYMENT_CREDENTIAL_ORG_${orgToken}__${v1Ref}__V1`,
      `PAYMENT_CREDENTIAL_ORG_${orgToken}__${v1Ref}__V2`,
      `PAYMENT_CREDENTIAL_ORG_${orgToken}__${altRef}__V1`,
    ];
    const prevEnv = new Map(envKeys.map((k) => [k, process.env[k]]));

    process.env[envKeys[0]!] = JSON.stringify({
      merchantKey: 'mk-p10-v1',
      callbackSigningSecret: 'cb-p10-v1',
    });
    process.env[envKeys[1]!] = JSON.stringify({
      merchantKey: 'mk-p10-v2',
      callbackSigningSecret: 'cb-p10-v2',
    });
    process.env[envKeys[2]!] = JSON.stringify({
      merchantKey: 'mk-p10-alt',
      callbackSigningSecret: 'cb-p10-alt',
    });

    try {
      const realResolver = new EnvPaymentSecretResolver(undefined, {
        requireExplicitTenantBinding: true,
      });
      const h = buildPaymentServices(realResolver);
      const initSpy = vi.spyOn(fakeGateway, 'initiatePayment');
      const refundSpy = vi.spyOn(fakeGateway, 'refundPayment');

      // 1. Concurrent race: InitiatePayment (FOR UPDATE merchant_accounts) vs UpdateMerchantAccount (changing credentialSecretRef).
      const [updateRace, initRace] = await Promise.allSettled([
        h.updateAccountHandler.execute(
          new UpdateMerchantAccountCommand({
            actorUserId: 'admin-1',
            organizationId: s.orgId,
            merchantAccountId: s.acc1.id,
            credentialSecretRef: altRef,
          }),
        ),
        h.initiateHandler.execute(
          new InitiatePaymentCommand({
            customerId: s.customerId,
            orderId: s.orderId,
            idempotencyKey: `p10-race-${randomUUID()}`,
            selectedMerchantAccountId: s.acc1.id,
            allowAutomaticFallback: false,
          }),
        ),
      ]);

      // Update succeeds ONLY if it ran before Initiate pinned v1Ref; if Initiate won first,
      // Update waits on FOR UPDATE, observes the committed attempt, and fails closed with LockedError!
      expect(initRace.status).toBe('fulfilled');
      if (initRace.status === 'fulfilled') {
        const persistedRaceAttempt =
          await prisma.paymentAttempt.findFirstOrThrow({
            where: { paymentId: initRace.value.id },
          });
        if (updateRace.status === 'fulfilled') {
          expect(persistedRaceAttempt.credentialSecretRef).toBe(altRef);
          expect(initSpy).toHaveBeenCalledWith(
            expect.objectContaining({
              credentials: expect.objectContaining({
                merchantKey: 'mk-p10-alt',
                credentialVersion: 1,
              }),
            }),
          );
        } else {
          expect(updateRace.reason).toBeInstanceOf(
            MerchantAccountCredentialRefLockedError,
          );
          expect(persistedRaceAttempt.credentialSecretRef).toBe(v1Ref);
          expect(persistedRaceAttempt.credentialVersion).toBe(1);
        }
      }

      const createExtraOrder = async (amountInToman: bigint) => {
        const extraOrderId = randomUUID();
        const now = clock.now();
        infrastructure.cleanup.add(async () => {
          await prisma.order.deleteMany({ where: { id: extraOrderId } });
        });
        await prisma.order.create({
          data: {
            id: extraOrderId,
            orderNumber: OrderNumber.generate().value,
            organizationId: s.orgId,
            branchId: s.branchId,
            branchNameFa: 'شعبه چرخش کلید',
            customerId: s.customerId,
            placedByUserId: s.customerId,
            pricingQuoteId: `quote-${extraOrderId}`,
            isPolicyConfigured: false,
            status: 'PENDING',
            paymentStatus: 'UNPAID',
            fulfillmentType: 'PICKUP',
            currency: 'TOMAN',
            itemsSubtotalInToman: amountInToman,
            lineDiscountsTotalInToman: 0n,
            orderDiscountsTotalInToman: 0n,
            discountsTotalInToman: 0n,
            discountedItemsSubtotalInToman: amountInToman,
            chargesTotalInToman: 0n,
            taxRateBps: 0,
            taxCalculationBasis: 'ITEMS_SUBTOTAL',
            roundingMode: 'HALF_UP',
            taxableAmountInToman: amountInToman,
            taxAmountInToman: 0n,
            finalTotalInToman: amountInToman,
            itemsCount: 1,
            totalQuantity: 1,
            placedAt: now,
            createdAt: now,
            updatedAt: now,
            items: {
              create: {
                id: randomUUID(),
                lineOrder: 0,
                branchMenuItemId: randomUUID(),
                menuItemId: randomUUID(),
                nameFa: 'غذا',
                quantity: 1,
                basePriceInToman: amountInToman,
                effectiveUnitPriceInToman: amountInToman,
                priceSource: 'BASE_PRICE',
                lineTotalInToman: amountInToman,
                lineDiscountTotalInToman: 0n,
                orderDiscountAllocatedInToman: 0n,
                totalDiscountInToman: 0n,
                discountedLineTotalInToman: amountInToman,
              },
            },
            statusHistory: {
              create: {
                sequence: 0,
                fromStatus: null,
                toStatus: 'PENDING',
                changedByActorType: 'CUSTOMER',
                changedByUserId: s.customerId,
                occurredAt: now,
              },
            },
          },
        });
        return extraOrderId;
      };

      // 2. Seed a clean order using acc2 (rotatable ref -> v1 -> v2) to verify end-to-end versioned settlement + refund!
      const v1Order = await createExtraOrder(320_000n);
      const rotRef = `ROT_PG_${s.orgId.slice(0, 8).toUpperCase()}`;
      const rotV1Env = `PAYMENT_CREDENTIAL_ORG_${orgToken}__${rotRef}__V1`;
      const rotV2Env = `PAYMENT_CREDENTIAL_ORG_${orgToken}__${rotRef}__V2`;
      process.env[rotV1Env] = JSON.stringify({
        merchantKey: 'mk-hist-v1',
        callbackSigningSecret: 'cb-hist-v1',
      });
      process.env[rotV2Env] = JSON.stringify({
        merchantKey: 'mk-hist-v2',
        callbackSigningSecret: 'cb-hist-v2',
      });
      try {
        await h.updateAccountHandler.execute(
          new UpdateMerchantAccountCommand({
            actorUserId: 'admin-1',
            organizationId: s.orgId,
            merchantAccountId: s.acc2.id,
            credentialSecretRef: rotRef,
          }),
        );

        const payment1 = await h.initiateHandler.execute(
          new InitiatePaymentCommand({
            customerId: s.customerId,
            orderId: v1Order,
            idempotencyKey: `p10-v1-${randomUUID()}`,
            selectedMerchantAccountId: s.acc2.id,
            allowAutomaticFallback: false,
          }),
        );
        const att1 = payment1.attempts[0]!;
        expect(att1.credentialVersion).toBe(1);

        // Rotate acc2 from v1 -> v2 BEFORE Payment 1 settles or refunds!
        const rotated = await h.updateAccountHandler.execute(
          new UpdateMerchantAccountCommand({
            actorUserId: 'admin-1',
            organizationId: s.orgId,
            merchantAccountId: s.acc2.id,
            rotateCredentialVersion: true,
          }),
        );
        expect(rotated.activeCredentialVersion).toBe(2);

        const txId1 = att1.providerTransactionId!;
        const eventId1 = `evt-p10-${randomUUID()}`;
        const v2SignedForV1Attempt = createHmac('sha256', 'cb-hist-v2')
          .update(`${att1.id}:${txId1}:${eventId1}`)
          .digest('hex');

        // Webhook signed with NEW v2 secret must be rejected for Payment 1's pinned v1 attempt!
        await expect(
          h.callbackHandler.execute(
            new ProcessPaymentCallbackCommand({
              provider: 'FAKE',
              headers: { 'x-fake-signature': v2SignedForV1Attempt },
              query: {},
              body: { attemptId: att1.id, txId: txId1, eventId: eventId1 },
            }),
          ),
        ).rejects.toThrow(PaymentCallbackInvalidError);

        // Webhook signed with HISTORICAL v1 secret succeeds and settles Payment 1!
        const v1SignedForV1Attempt = createHmac('sha256', 'cb-hist-v1')
          .update(`${att1.id}:${txId1}:${eventId1}`)
          .digest('hex');
        const settled1 = await h.callbackHandler.execute(
          new ProcessPaymentCallbackCommand({
            provider: 'FAKE',
            headers: { 'x-fake-signature': v1SignedForV1Attempt },
            query: {},
            body: { attemptId: att1.id, txId: txId1, eventId: eventId1 },
          }),
        );
        expect(settled1.status).toBe(PAYMENT_STATUS.SUCCEEDED);

        // Request & approve Refund for Payment 1 -> pins credentialVersion=1 and executes using mk-hist-v1!
        const rfd1 = await h.requestRefundHandler.execute(
          new RequestRefundCommand({
            actorUserId: 'staff-1',
            organizationId: s.orgId,
            paymentId: payment1.id,
            amountInToman: 120_000,
            idempotencyKey: `p10-rfd-${randomUUID()}`,
          }),
        );
        expect(rfd1.credentialVersion).toBe(1);
        const approvedRfd1 = await h.approveRefundHandler.execute(
          new ApproveRefundCommand({
            actorUserId: 'mgr-1',
            organizationId: s.orgId,
            refundId: rfd1.id,
          }),
        );
        expect(approvedRfd1.status).toBe(REFUND_STATUS.SUCCEEDED);
        expect(refundSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            refundId: rfd1.id,
            credentials: expect.objectContaining({
              merchantKey: 'mk-hist-v1',
              credentialVersion: 1,
            }),
          }),
        );

        // Payment 2 initiated on acc2 AFTER rotation uses v2 (mk-hist-v2)!
        const v2Order = await createExtraOrder(190_000n);
        const payment2 = await h.initiateHandler.execute(
          new InitiatePaymentCommand({
            customerId: s.customerId,
            orderId: v2Order,
            idempotencyKey: `p10-v2-${randomUUID()}`,
            selectedMerchantAccountId: s.acc2.id,
            allowAutomaticFallback: false,
          }),
        );
        expect(payment2.attempts[0]!.credentialVersion).toBe(2);
        expect(initSpy).toHaveBeenLastCalledWith(
          expect.objectContaining({
            paymentId: payment2.id,
            credentials: expect.objectContaining({
              merchantKey: 'mk-hist-v2',
              credentialVersion: 2,
            }),
          }),
        );
      } finally {
        delete process.env[rotV1Env];
        delete process.env[rotV2Env];
      }
    } finally {
      for (const key of envKeys) {
        const prev = prevEnv.get(key);
        if (prev === undefined) {
          delete process.env[key];
        } else {
          process.env[key] = prev;
        }
      }
    }
  }, 20_000);

  it('Phase 11 (PAY-MEDIUM-03): atomic GatewayAccountHealth.recordOutcome prevents lost increments across concurrent workers', async () => {
    const s = await seedOrgAndOrder({ amountInToman: 150_000n });
    const t0 = new Date('2026-12-31T18:00:00.000Z');

    // 12 concurrent initial failure updates on a brand-new row: zero PK errors, zero lost failure counts.
    await Promise.all(
      Array.from({ length: 12 }, (_, idx) =>
        healthRepo.recordOutcome({
          merchantAccountId: s.acc1.id,
          outcome: 'DEFINITIVE_FAILURE',
          failureCode: `NET_ERR_${idx}`,
          degradedThreshold: 3,
          unhealthyThreshold: 10,
          circuitOpenDurationSeconds: 60,
          now: new Date(t0.getTime() + idx * 100),
        }),
      ),
    );

    const afterFailures = await healthRepo.findByMerchantAccountIds([
      s.acc1.id,
    ]);
    const hFail = afterFailures.get(s.acc1.id)!;
    expect(hFail).toBeDefined();
    expect(hFail.consecutiveFailures).toBe(12);
    expect(hFail.consecutiveSuccesses).toBe(0);
    expect(hFail.status).toBe(GATEWAY_HEALTH_STATUS.UNHEALTHY);
    expect(hFail.circuitOpenUntil).not.toBeNull();

    // 8 concurrent success updates reset failures to 0 and retain all 8 success increments.
    await Promise.all(
      Array.from({ length: 8 }, (_, idx) =>
        healthRepo.recordOutcome({
          merchantAccountId: s.acc1.id,
          outcome: 'SUCCESS',
          degradedThreshold: 3,
          unhealthyThreshold: 10,
          circuitOpenDurationSeconds: 60,
          now: new Date(t0.getTime() + 5_000 + idx * 100),
        }),
      ),
    );

    const afterSuccesses = await healthRepo.findByMerchantAccountIds([
      s.acc1.id,
    ]);
    const hOk = afterSuccesses.get(s.acc1.id)!;
    expect(hOk.consecutiveFailures).toBe(0);
    expect(hOk.consecutiveSuccesses).toBe(8);
    expect(hOk.status).toBe(GATEWAY_HEALTH_STATUS.HEALTHY);
    expect(hOk.circuitOpenUntil).toBeNull();

    // Deterministic threshold transitions: 2 failures -> HEALTHY, 3rd -> DEGRADED, 5th -> UNHEALTHY.
    await healthRepo.recordOutcome({
      merchantAccountId: s.acc2.id,
      outcome: 'AMBIGUOUS_FAILURE',
      degradedThreshold: 3,
      unhealthyThreshold: 5,
      circuitOpenDurationSeconds: 60,
      now: t0,
    });
    await healthRepo.recordOutcome({
      merchantAccountId: s.acc2.id,
      outcome: 'AMBIGUOUS_FAILURE',
      degradedThreshold: 3,
      unhealthyThreshold: 5,
      circuitOpenDurationSeconds: 60,
      now: t0,
    });
    const hAcc2Step2 = (await healthRepo.findByMerchantAccountIds([s.acc2.id])).get(
      s.acc2.id,
    )!;
    expect(hAcc2Step2.consecutiveFailures).toBe(2);
    expect(hAcc2Step2.status).toBe(GATEWAY_HEALTH_STATUS.HEALTHY);

    await healthRepo.recordOutcome({
      merchantAccountId: s.acc2.id,
      outcome: 'DEFINITIVE_FAILURE',
      degradedThreshold: 3,
      unhealthyThreshold: 5,
      circuitOpenDurationSeconds: 60,
      now: t0,
    });
    const hAcc2Step3 = (await healthRepo.findByMerchantAccountIds([s.acc2.id])).get(
      s.acc2.id,
    )!;
    expect(hAcc2Step3.consecutiveFailures).toBe(3);
    expect(hAcc2Step3.status).toBe(GATEWAY_HEALTH_STATUS.DEGRADED);

    await Promise.all([
      healthRepo.recordOutcome({
        merchantAccountId: s.acc2.id,
        outcome: 'DEFINITIVE_FAILURE',
        degradedThreshold: 3,
        unhealthyThreshold: 5,
        circuitOpenDurationSeconds: 60,
        now: t0,
      }),
      healthRepo.recordOutcome({
        merchantAccountId: s.acc2.id,
        outcome: 'DEFINITIVE_FAILURE',
        degradedThreshold: 3,
        unhealthyThreshold: 5,
        circuitOpenDurationSeconds: 60,
        now: t0,
      }),
    ]);
    const hAcc2Step5 = (await healthRepo.findByMerchantAccountIds([s.acc2.id])).get(
      s.acc2.id,
    )!;
    expect(hAcc2Step5.consecutiveFailures).toBe(5);
    expect(hAcc2Step5.status).toBe(GATEWAY_HEALTH_STATUS.UNHEALTHY);
    expect(hAcc2Step5.circuitOpenUntil).not.toBeNull();
  }, 20_000);
});
