import 'dotenv/config';

import { createHmac, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { getQueueToken } from '@nestjs/bullmq';
import { Test } from '@nestjs/testing';
import type { Queue } from 'bullmq';
import { hash } from 'argon2';
import { Redis } from 'ioredis';
import request from 'supertest';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { synchronizeAccessControlRegistry } from '../../../prisma/seed/access-control-seed.js';
import { appCreate } from '../../../src/app.create.js';
import { OUTBOUND_EMAIL_PROVIDER } from '../../../src/contexts/outbound-email/application/ports/outbound-email-provider.port.js';
import { FakePaymentGatewayAdapter } from '../../../src/contexts/payment/infrastructure/gateways/fake-payment-gateway.adapter.js';
import {
  PAYMENT_EXPIRATION_QUEUE,
  PAYMENT_OUTBOX_QUEUE,
  PAYMENT_RECONCILIATION_QUEUE,
} from '../../../src/contexts/payment/infrastructure/jobs/payment-background.jobs.js';
import { PaymentReconciliationService } from '../../../src/contexts/payment/application/services/payment-reconciliation.service.js';
import { OrderNumber } from '../../../src/contexts/order/domain/value-objects/order-number.vo.js';
import { PrismaService } from '../../../src/prisma/prisma.service.js';

const originalDatabaseUrl = process.env.DATABASE_URL;
const originalBullMqPrefix = process.env.BULLMQ_PREFIX;
const originalRateLimitKeyPrefix = process.env.RATE_LIMIT_KEY_PREFIX;
const originalCredA = process.env.PAYMENT_CREDENTIAL_E2E_PRIMARY;
const originalCredB = process.env.PAYMENT_CREDENTIAL_E2E_SECONDARY;

const testBullMqPrefix = `tarkhineh-payment-e2e-${randomUUID()}`;
const testRateLimitKeyPrefix = `tarkhineh-payment-e2e-rl-${randomUUID()}`;

function createTestDatabaseUrl(configuredUrl: string | undefined): string {
  if (!configuredUrl) {
    throw new Error('DATABASE_URL must be configured for E2E tests');
  }
  const url = new URL(configuredUrl);
  const databaseName = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
  if (databaseName === 'tarkhineh_test') {
    return url.toString();
  }
  if (databaseName !== 'tarkhineh_db') {
    throw new Error('Refusing to run E2E tests against an unexpected database');
  }
  url.pathname = '/tarkhineh_test';
  return url.toString();
}

function restoreEnv(name: string, originalValue: string | undefined): void {
  if (originalValue === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = originalValue;
  }
}

async function clearTestRedisNamespace(prefix: string): Promise<void> {
  const redis = new Redis({
    host: process.env.REDIS_HOST ?? '127.0.0.1',
    port: Number(process.env.REDIS_PORT ?? 6379),
    connectTimeout: 1_000,
    commandTimeout: 500,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    lazyConnect: true,
    retryStrategy: () => null,
  });
  try {
    await redis.connect();
    let cursor = '0';
    do {
      const [nextCursor, keys] = await redis.scan(
        cursor,
        'MATCH',
        `${prefix}:*`,
        'COUNT',
        100,
      );
      cursor = nextCursor;
      if (keys.length > 0) {
        await redis.del(...keys);
      }
    } while (cursor !== '0');
  } catch {
    // Ignore cleanup errors
  } finally {
    try {
      await redis.quit();
    } catch {
      redis.disconnect();
    }
  }
}

describe('Payment Bounded Context End-to-End (HTTP E2E)', () => {
  let app: INestApplication | undefined;
  let prisma: PrismaService;
  let fakeGateway: FakePaymentGatewayAdapter;
  let reconciliationService: PaymentReconciliationService;

  const createdUserIds = new Set<string>();
  const createdOrgIds = new Set<string>();
  const createdOrderIds = new Set<string>();

  const outboundEmailProviderMock = {
    send: vi.fn().mockResolvedValue({ providerMessageId: 'pay-e2e-msg-id' }),
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = createTestDatabaseUrl(originalDatabaseUrl);
    process.env.BULLMQ_PREFIX = testBullMqPrefix;
    process.env.RATE_LIMIT_KEY_PREFIX = testRateLimitKeyPrefix;
    process.env.PAYMENT_CREDENTIAL_E2E_PRIMARY = JSON.stringify({
      merchantKey: 'e2e-primary-secret-key',
      callbackSigningSecret: 'e2e-primary-hmac-secret',
    });
    process.env.PAYMENT_CREDENTIAL_E2E_SECONDARY = JSON.stringify({
      merchantKey: 'e2e-secondary-secret-key',
      callbackSigningSecret: 'e2e-secondary-hmac-secret',
    });

    const { AppModule } = await import('../../../src/app.module.js');
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(OUTBOUND_EMAIL_PROVIDER)
      .useValue(outboundEmailProviderMock)
      .compile();

    app = moduleRef.createNestApplication();
    appCreate(app);
    await app.init();

    prisma = app.get(PrismaService);
    fakeGateway = app.get(FakePaymentGatewayAdapter);
    reconciliationService = app.get(PaymentReconciliationService);
    await prisma.$transaction((tx) => synchronizeAccessControlRegistry(tx));
  });

  afterEach(async () => {
    fakeGateway.resetScenarios();
    await clearTestRedisNamespace(testRateLimitKeyPrefix);
    try {
      if (createdOrderIds.size > 0) {
        const orderIds = [...createdOrderIds];
        await prisma.paymentSettlementRecovery.deleteMany({
          where: { orderId: { in: orderIds } },
        });
        await prisma.refundStatusHistory.deleteMany({
          where: { refund: { orderId: { in: orderIds } } },
        });
        await prisma.refund.deleteMany({
          where: { orderId: { in: orderIds } },
        });
        await prisma.paymentAttempt.deleteMany({
          where: { payment: { orderId: { in: orderIds } } },
        });
        await prisma.paymentStatusHistory.deleteMany({
          where: { payment: { orderId: { in: orderIds } } },
        });
        await prisma.paymentInitiationOperation.deleteMany({
          where: { orderId: { in: orderIds } },
        });
        await prisma.paymentOutboxEvent.deleteMany({
          where: { orderId: { in: orderIds } },
        });
        await prisma.payment.deleteMany({
          where: { orderId: { in: orderIds } },
        });
        await prisma.outboundEmailMessage.deleteMany({
          where: { aggregateType: 'Order', aggregateId: { in: orderIds } },
        });
        await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
        createdOrderIds.clear();
      }
      if (createdOrgIds.size > 0) {
        const orgIds = [...createdOrgIds];
        const orgAccounts = await prisma.merchantAccount.findMany({
          where: { organizationId: { in: orgIds } },
          select: { id: true },
        });
        const accountIds = orgAccounts.map((a) => a.id);
        if (accountIds.length > 0) {
          await prisma.paymentSettlementRecovery.deleteMany({
            where: { merchantAccountId: { in: accountIds } },
          });
        }
        await prisma.refundStatusHistory.deleteMany({
          where: { refund: { organizationId: { in: orgIds } } },
        });
        await prisma.refund.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
        if (accountIds.length > 0) {
          await prisma.paymentCallbackInbox.deleteMany({
            where: { merchantAccountId: { in: accountIds } },
          });
        }
        await prisma.paymentAttempt.deleteMany({
          where: { payment: { organizationId: { in: orgIds } } },
        });
        await prisma.paymentStatusHistory.deleteMany({
          where: { payment: { organizationId: { in: orgIds } } },
        });
        await prisma.paymentInitiationOperation.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
        await prisma.paymentOutboxEvent.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
        await prisma.payment.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
        await prisma.paymentRoutingPolicy.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
        await prisma.merchantAccount.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
        await prisma.branch.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
        await prisma.organization.deleteMany({ where: { id: { in: orgIds } } });
        createdOrgIds.clear();
      }
      if (createdUserIds.size > 0) {
        await prisma.user.deleteMany({
          where: { id: { in: [...createdUserIds] } },
        });
        createdUserIds.clear();
      }
    } catch {
      // Ignore cleanup failures
    }
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    await clearTestRedisNamespace(testBullMqPrefix);
    await clearTestRedisNamespace(testRateLimitKeyPrefix);
    restoreEnv('DATABASE_URL', originalDatabaseUrl);
    restoreEnv('BULLMQ_PREFIX', originalBullMqPrefix);
    restoreEnv('RATE_LIMIT_KEY_PREFIX', originalRateLimitKeyPrefix);
    restoreEnv('PAYMENT_CREDENTIAL_E2E_PRIMARY', originalCredA);
    restoreEnv('PAYMENT_CREDENTIAL_E2E_SECONDARY', originalCredB);
  });

  async function loginAs(email: string, password: string): Promise<string> {
    const res = await request(app!.getHttpServer())
      .post('/auth/login/email')
      .send({ email, password })
      .expect(200);
    return res.body.accessToken as string;
  }

  async function setupWorld() {
    const suffix = randomUUID().slice(0, 8);
    const password = 'StrongPassword!123';
    const passwordHash = await hash(password);

    const ownerId = randomUUID();
    const ownerEmail = `pay-owner-${suffix}@example.com`;
    const branchMgrId = randomUUID();
    const branchMgrEmail = `pay-bm-${suffix}@example.com`;
    const customerId = randomUUID();
    const customerEmail = `pay-cust-${suffix}@example.com`;

    await prisma.user.createMany({
      data: [
        {
          id: ownerId,
          email: ownerEmail,
          passwordHash,
          status: 'ACTIVE',
          emailVerifiedAt: new Date(),
        },
        {
          id: branchMgrId,
          email: branchMgrEmail,
          passwordHash,
          status: 'ACTIVE',
          emailVerifiedAt: new Date(),
        },
        {
          id: customerId,
          email: customerEmail,
          passwordHash,
          status: 'ACTIVE',
          emailVerifiedAt: new Date(),
        },
      ],
    });
    createdUserIds.add(ownerId);
    createdUserIds.add(branchMgrId);
    createdUserIds.add(customerId);

    const orgId = randomUUID();
    const branchId = randomUUID();
    await prisma.organization.create({
      data: {
        id: orgId,
        name: `Pay Org ${suffix}`,
        slug: `pay-org-${suffix}`,
        status: 'ACTIVE',
        ownerUserId: ownerId,
      },
    });
    createdOrgIds.add(orgId);

    await prisma.branch.create({
      data: {
        id: branchId,
        organizationId: orgId,
        nameFa: 'شعبه مرکزی',
        slug: `branch-${suffix}`,
        status: 'ACTIVE',
        addressFa: 'تهران',
        cityFa: 'تهران',
        countryCode: 'IR',
        timeZoneId: 'Asia/Tehran',
      },
    });

    const ownerRole = await prisma.role.findFirstOrThrow({
      where: { code: 'ORGANIZATION_OWNER', definitionScope: 'SYSTEM' },
    });
    const bmRole = await prisma.role.findFirstOrThrow({
      where: { code: 'BRANCH_MANAGER', definitionScope: 'SYSTEM' },
    });

    const ownerMembershipId = randomUUID();
    const bmMembershipId = randomUUID();
    const bmBranchMembershipId = randomUUID();

    await prisma.organizationMembership.createMany({
      data: [
        {
          id: ownerMembershipId,
          organizationId: orgId,
          userId: ownerId,
          status: 'ACTIVE',
        },
        {
          id: bmMembershipId,
          organizationId: orgId,
          userId: branchMgrId,
          status: 'ACTIVE',
        },
      ],
    });
    await prisma.branchMembership.create({
      data: {
        id: bmBranchMembershipId,
        organizationId: orgId,
        branchId,
        organizationMembershipId: bmMembershipId,
        status: 'ACTIVE',
      },
    });
    await prisma.roleAssignment.createMany({
      data: [
        {
          id: randomUUID(),
          roleId: ownerRole.id,
          organizationMembershipId: ownerMembershipId,
        },
        {
          id: randomUUID(),
          roleId: bmRole.id,
          branchMembershipId: bmBranchMembershipId,
        },
      ],
    });

    const ownerToken = await loginAs(ownerEmail, password);
    const branchMgrToken = await loginAs(branchMgrEmail, password);
    const customerToken = await loginAs(customerEmail, password);

    const acc1Res = await request(app!.getHttpServer())
      .post(`/organizations/${orgId}/payment-accounts`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        provider: 'FAKE',
        displayName: 'Primary Fake',
        environment: 'SANDBOX',
        credentialSecretRef: 'E2E_PRIMARY',
      })
      .expect(201);

    const acc2Res = await request(app!.getHttpServer())
      .post(`/organizations/${orgId}/payment-accounts`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        provider: 'FAKE',
        displayName: 'Secondary Fake',
        environment: 'SANDBOX',
        credentialSecretRef: 'E2E_SECONDARY',
      })
      .expect(201);

    // Ensure credentialSecretRef and secret values are NEVER leaked.
    expect(acc1Res.body.credentialSecretRef).toBeUndefined();
    expect(JSON.stringify(acc1Res.body)).not.toContain(
      'e2e-primary-secret-key',
    );
    expect(acc1Res.body.credentialConfigured).toBe(true);

    await request(app!.getHttpServer())
      .put(`/organizations/${orgId}/payment-routing`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        selectionMode: 'BOTH',
        entries: [
          {
            merchantAccountId: acc1Res.body.id,
            priority: 1,
            customerSelectable: true,
            automaticEligible: true,
            enabled: true,
          },
          {
            merchantAccountId: acc2Res.body.id,
            priority: 2,
            customerSelectable: true,
            automaticEligible: true,
            enabled: true,
          },
        ],
      })
      .expect(200);

    return {
      orgId,
      branchId,
      ownerId,
      customerId,
      ownerToken,
      branchMgrToken,
      customerToken,
      acc1Id: acc1Res.body.id as string,
      acc2Id: acc2Res.body.id as string,
    };
  }

  async function createOrder(
    orgId: string,
    branchId: string,
    customerId: string,
    amountInToman = 500_000n,
  ): Promise<string> {
    const orderId = randomUUID();
    await prisma.order.create({
      data: {
        id: orderId,
        orderNumber: OrderNumber.generate().value,
        organizationId: orgId,
        branchId,
        branchNameFa: 'شعبه مرکزی',
        customerId,
        placedByUserId: customerId,
        pricingQuoteId: `quote-e2e-${orderId}`,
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
        placedAt: new Date(),
        items: {
          create: {
            id: randomUUID(),
            lineOrder: 0,
            branchMenuItemId: randomUUID(),
            menuItemId: randomUUID(),
            nameFa: 'کباب تست',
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
            changedByUserId: customerId,
            occurredAt: new Date(),
          },
        },
      },
    });
    createdOrderIds.add(orderId);
    return orderId;
  }

  it('covers online payment, client-amount rejection, duplicate callback, partial refunds, manager approval gate, and Branch rejection refund creation', async () => {
    const w = await setupWorld();
    const orderId = await createOrder(
      w.orgId,
      w.branchId,
      w.customerId,
      500_000n,
    );

    // 1. Safe gateway options list.
    const gwList = await request(app!.getHttpServer())
      .get(`/orders/${orderId}/payment-gateways`)
      .set('Authorization', `Bearer ${w.customerToken}`)
      .expect(200);
    expect(gwList.body.options).toHaveLength(2);
    expect(JSON.stringify(gwList.body)).not.toContain('E2E_PRIMARY');

    // 2. Client-supplied amount field is rejected by forbidNonWhitelisted.
    await request(app!.getHttpServer())
      .post(`/orders/${orderId}/payments`)
      .set('Authorization', `Bearer ${w.customerToken}`)
      .set('Idempotency-Key', 'e2e-tamper')
      .send({ amountInToman: 1 })
      .expect(400);

    // 3. Initiate payment (automatic routing).
    const initRes = await request(app!.getHttpServer())
      .post(`/orders/${orderId}/payments`)
      .set('Authorization', `Bearer ${w.customerToken}`)
      .set('Idempotency-Key', 'e2e-init-1')
      .send({})
      .expect(201);
    expect(initRes.body.payableAmountInToman).toBe(500_000);
    const paymentId = initRes.body.id as string;
    const redirectUrl = new URL(initRes.body.attempts[0].redirectUrl as string);
    const attemptId = initRes.body.attempts[0].id as string;
    const txId = redirectUrl.searchParams.get('txId')!;
    const cbToken = redirectUrl.searchParams.get('token')!;

    // 4. Duplicate initiation with same idempotency key replays same payment.
    const replayRes = await request(app!.getHttpServer())
      .post(`/orders/${orderId}/payments`)
      .set('Authorization', `Bearer ${w.customerToken}`)
      .set('Idempotency-Key', 'e2e-init-1')
      .send({})
      .expect(201);
    expect(replayRes.body.id).toBe(paymentId);

    // 5. Same idempotency key with different payload conflicts (409).
    await request(app!.getHttpServer())
      .post(`/orders/${orderId}/payments`)
      .set('Authorization', `Bearer ${w.customerToken}`)
      .set('Idempotency-Key', 'e2e-init-1')
      .send({ selectedMerchantAccountId: w.acc2Id })
      .expect(409);

    // 6. Concurrent initiation with different idempotency key is blocked.
    await request(app!.getHttpServer())
      .post(`/orders/${orderId}/payments`)
      .set('Authorization', `Bearer ${w.customerToken}`)
      .set('Idempotency-Key', 'e2e-init-different')
      .send({})
      .expect(422);

    // 7. Public callback returns minimal ack only and triggers server-side verification -> SUCCEEDED & Order PAID!
    const cb1 = await request(app!.getHttpServer())
      .get('/payments/callbacks/fake')
      .query({ attemptId, txId, token: cbToken })
      .expect(200);
    expect(cb1.body).toEqual({
      received: true,
      paymentId,
      status: 'SUCCEEDED',
    });
    expect(cb1.body.organizationId).toBeUndefined();
    expect(cb1.body.orderId).toBeUndefined();
    expect(cb1.body.customerId).toBeUndefined();
    expect(cb1.body.attempts).toBeUndefined();

    // Replaying an already-consumed fake callback token is rejected (400).
    const replayTokenRes = await request(app!.getHttpServer())
      .get('/payments/callbacks/fake')
      .query({ attemptId, txId, token: cbToken })
      .expect(400);
    expect(replayTokenRes.body.code).toBe('PAYMENT.CALLBACK_INVALID');

    // Duplicate signed webhook is idempotent (200) and does not duplicate outbox payment.succeeded events.
    const whSig = createHmac('sha256', 'e2e-primary-hmac-secret')
      .update(`${attemptId}:${txId}:evt-dup-1`)
      .digest('hex');
    await request(app!.getHttpServer())
      .post(`/payments/webhooks/fake?attemptId=${attemptId}`)
      .set('x-fake-signature', whSig)
      .send({ attemptId, txId, eventId: 'evt-dup-1' })
      .expect(200);
    await request(app!.getHttpServer())
      .post(`/payments/webhooks/fake?attemptId=${attemptId}`)
      .set('x-fake-signature', whSig)
      .send({ attemptId, txId, eventId: 'evt-dup-1' })
      .expect(200);

    const succeededEvents = await prisma.paymentOutboxEvent.count({
      where: { paymentId, eventType: 'payment.succeeded' },
    });
    expect(succeededEvents).toBe(1);

    // Both individual and list queries redact expired/settled redirectUrl.
    const singleRead = await request(app!.getHttpServer())
      .get(`/payments/${paymentId}`)
      .set('Authorization', `Bearer ${w.customerToken}`)
      .expect(200);
    expect(singleRead.body.attempts[0].redirectUrl).toBeNull();
    const listRead = await request(app!.getHttpServer())
      .get(`/organizations/${w.orgId}/payments`)
      .set('Authorization', `Bearer ${w.ownerToken}`)
      .expect(200);
    expect(listRead.body.items[0].attempts[0].redirectUrl).toBeNull();

    const orderAfterPay = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
    });
    expect(orderAfterPay.paymentStatus).toBe('PAID');

    // 8. Branch manager can request partial refund (200_000) but CANNOT approve (403)!
    const rfd1 = await request(app!.getHttpServer())
      .post(`/organizations/${w.orgId}/payments/${paymentId}/refunds`)
      .set('Authorization', `Bearer ${w.branchMgrToken}`)
      .set('Idempotency-Key', 'e2e-rfd-1')
      .send({ amountInToman: 200_000, reason: 'Partial item unavailable' })
      .expect(201);
    expect(rfd1.body.status).toBe('REQUESTED');

    await request(app!.getHttpServer())
      .post(`/organizations/${w.orgId}/refunds/${rfd1.body.id}/approve`)
      .set('Authorization', `Bearer ${w.branchMgrToken}`)
      .send({})
      .expect(403);

    // Org owner approves refund -> SUCCEEDED & Order PARTIALLY_REFUNDED.
    const approved1 = await request(app!.getHttpServer())
      .post(`/organizations/${w.orgId}/refunds/${rfd1.body.id}/approve`)
      .set('Authorization', `Bearer ${w.ownerToken}`)
      .send({ note: 'Approved partial' })
      .expect(200);
    expect(approved1.body.status).toBe('SUCCEEDED');

    const orderAfterPartial = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
    });
    expect(orderAfterPartial.paymentStatus).toBe('PARTIALLY_REFUNDED');

    // 9. Duplicate refund request replays; exceeding remaining capacity fails!
    const rfd1Replay = await request(app!.getHttpServer())
      .post(`/organizations/${w.orgId}/payments/${paymentId}/refunds`)
      .set('Authorization', `Bearer ${w.branchMgrToken}`)
      .set('Idempotency-Key', 'e2e-rfd-1')
      .send({ amountInToman: 200_000, reason: 'Partial item unavailable' })
      .expect(201);
    expect(rfd1Replay.body.id).toBe(rfd1.body.id);

    await request(app!.getHttpServer())
      .post(`/organizations/${w.orgId}/payments/${paymentId}/refunds`)
      .set('Authorization', `Bearer ${w.ownerToken}`)
      .set('Idempotency-Key', 'e2e-rfd-over')
      .send({ amountInToman: 300_001 })
      .expect(422);

    // 10. Explicit Branch rejection of this paid Order creates EXACTLY ONE pending REQUESTED refund for remaining 300_000!
    const rejectRes = await request(app!.getHttpServer())
      .post(
        `/organizations/${w.orgId}/branches/${w.branchId}/orders/${orderId}/reject`,
      )
      .set('Authorization', `Bearer ${w.branchMgrToken}`)
      .send({ reason: 'Branch closed unexpectedly' })
      .expect(200);
    expect(rejectRes.body.cancellation?.cancellationCategory).toBe(
      'BRANCH_REJECTED',
    );

    const branchRefunds = await prisma.refund.findMany({
      where: { orderId, sourceType: 'ORDER_BRANCH_REJECTION' },
    });
    expect(branchRefunds).toHaveLength(1);
    expect(branchRefunds[0]!.status).toBe('REQUESTED');
    expect(Number(branchRefunds[0]!.amountInToman)).toBe(300_000);

    // Rejecting that refund releases capacity; unsupported capability routes to MANUAL_ACTION_REQUIRED.
    await request(app!.getHttpServer())
      .post(`/organizations/${w.orgId}/refunds/${branchRefunds[0]!.id}/reject`)
      .set('Authorization', `Bearer ${w.ownerToken}`)
      .send({ reason: 'Re-creating manually' })
      .expect(200);

    fakeGateway.setCapabilities({ supportsPartialRefund: false });
    const manualReq = await request(app!.getHttpServer())
      .post(`/organizations/${w.orgId}/payments/${paymentId}/refunds`)
      .set('Authorization', `Bearer ${w.ownerToken}`)
      .set('Idempotency-Key', 'e2e-rfd-manual')
      .send({ amountInToman: 100_000, reason: 'Manual bank refund' })
      .expect(201);
    const manualApproved = await request(app!.getHttpServer())
      .post(`/organizations/${w.orgId}/refunds/${manualReq.body.id}/approve`)
      .set('Authorization', `Bearer ${w.ownerToken}`)
      .send({})
      .expect(200);
    expect(manualApproved.body.status).toBe('MANUAL_ACTION_REQUIRED');

    const manualDone = await request(app!.getHttpServer())
      .post(
        `/organizations/${w.orgId}/refunds/${manualReq.body.id}/complete-manual`,
      )
      .set('Authorization', `Bearer ${w.ownerToken}`)
      .send({ manualReference: 'WIRE-12345', note: 'Bank transfer sent' })
      .expect(200);
    expect(manualDone.body.status).toBe('SUCCEEDED');
  });

  it('handles definitive failure fallback, UNKNOWN outcome blocking + reconciliation recovery, and full refund', async () => {
    const w = await setupWorld();
    const orderId = await createOrder(
      w.orgId,
      w.branchId,
      w.customerId,
      250_000n,
    );

    // Primary fails with UNKNOWN timeout -> blocks retries -> reconciled to SUCCEEDED!
    fakeGateway.setScenario(w.acc1Id, {
      initiateOutcome: {
        outcome: 'UNKNOWN',
        reasonCode: 'READ_TIMEOUT',
        reasonMessage: 'Provider timed out',
      },
    });

    const uRes = await request(app!.getHttpServer())
      .post(`/orders/${orderId}/payments`)
      .set('Authorization', `Bearer ${w.customerToken}`)
      .set('Idempotency-Key', 'e2e-unknown-1')
      .send({})
      .expect(201);
    expect(uRes.body.status).toBe('REQUIRES_RECONCILIATION');

    // Retry blocked with 409 while UNKNOWN!
    await request(app!.getHttpServer())
      .post(`/orders/${orderId}/payments`)
      .set('Authorization', `Bearer ${w.customerToken}`)
      .set('Idempotency-Key', 'e2e-unknown-2')
      .send({})
      .expect(409);

    // Make reconciliation job due immediately and resolve as SUCCEEDED.
    const attemptId = uRes.body.attempts[0].id as string;
    await prisma.paymentAttempt.update({
      where: { id: attemptId },
      data: { nextReconcileAt: new Date(Date.now() - 5_000) },
    });
    fakeGateway.resetScenarios();
    await reconciliationService.runReconciliationBatch();

    const afterRecon = await request(app!.getHttpServer())
      .get(`/payments/${uRes.body.id}`)
      .set('Authorization', `Bearer ${w.customerToken}`)
      .expect(200);
    expect(afterRecon.body.status).toBe('SUCCEEDED');

    // Full refund transitions Order.paymentStatus -> REFUNDED.
    const fullRfd = await request(app!.getHttpServer())
      .post(`/organizations/${w.orgId}/payments/${uRes.body.id}/refunds`)
      .set('Authorization', `Bearer ${w.ownerToken}`)
      .set('Idempotency-Key', 'e2e-full-rfd')
      .send({ amountInToman: 250_000, reason: 'Full refund' })
      .expect(201);
    const fullApproved = await request(app!.getHttpServer())
      .post(`/organizations/${w.orgId}/refunds/${fullRfd.body.id}/approve`)
      .set('Authorization', `Bearer ${w.ownerToken}`)
      .send({})
      .expect(200);
    expect(fullApproved.body.status).toBe('SUCCEEDED');

    const refundedOrder = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
    });
    expect(refundedOrder.paymentStatus).toBe('REFUNDED');

    // Sanity check queue constant referenced
    expect(PAYMENT_RECONCILIATION_QUEUE).toBe('payment-reconciliation');
  });

  it('distinguishes generic /cancel (OPERATIONAL_FAILURE) from /reject (BRANCH_REJECTED), handles late settlement recovery, redacts replayed redirectUrl, and locks credentialSecretRef', async () => {
    const w = await setupWorld();

    // A) Generic staff cancel on unpaid PENDING Order records OPERATIONAL_FAILURE; late verified callback still settles & creates CANCELLED_ORDER_SETTLEMENT refund!
    const orderOpId = await createOrder(
      w.orgId,
      w.branchId,
      w.customerId,
      200_000n,
    );
    createdOrderIds.add(orderOpId);
    const initOpRes = await request(app!.getHttpServer())
      .post(`/orders/${orderOpId}/payments`)
      .set('Authorization', `Bearer ${w.customerToken}`)
      .set('Idempotency-Key', 'e2e-remed-op-1')
      .send({})
      .expect(201);
    const opAttempt = initOpRes.body.attempts[0];
    expect(initOpRes.body.initiation?.status).toBe('COMPLETED');
    expect(opAttempt.redirectUrl).toBeTruthy();

    const cancelOpRes = await request(app!.getHttpServer())
      .post(
        `/organizations/${w.orgId}/branches/${w.branchId}/orders/${orderOpId}/cancel`,
      )
      .set('Authorization', `Bearer ${w.branchMgrToken}`)
      .send({ reason: 'POS printer jammed' })
      .expect(200);
    expect(cancelOpRes.body.cancellation?.cancellationCategory).toBe(
      'OPERATIONAL_FAILURE',
    );

    // Replay BEFORE settlement returns attempt; now deliver late verified callback AFTER cancellation!
    const sigOp = createHmac('sha256', 'e2e-primary-hmac-secret')
      .update(`${opAttempt.id}:${opAttempt.providerTransactionId}:evt-remed-op`)
      .digest('hex');
    const settledLateRes = await request(app!.getHttpServer())
      .post(`/payments/callbacks/fake?attemptId=${opAttempt.id}`)
      .set('x-fake-signature', sigOp)
      .send({
        attemptId: opAttempt.id,
        txId: opAttempt.providerTransactionId,
        eventId: 'evt-remed-op',
      })
      .expect(200);
    expect(settledLateRes.body.status).toBe('SUCCEEDED');

    const lateOrder = await prisma.order.findUniqueOrThrow({
      where: { id: orderOpId },
    });
    expect(lateOrder.status).toBe('CANCELLED');
    expect(lateOrder.cancellationCategory).toBe('OPERATIONAL_FAILURE');
    expect(lateOrder.paymentStatus).toBe('PAID');

    const opRefunds = await prisma.refund.findMany({
      where: { orderId: orderOpId },
    });
    expect(opRefunds).toHaveLength(1);
    expect(opRefunds[0]!.sourceType).toBe('CANCELLED_ORDER_SETTLEMENT');
    expect(opRefunds[0]!.status).toBe('REQUESTED');

    // Replaying same idempotency key after settlement redacts redirectUrl and never creates a second attempt.
    const replayRes = await request(app!.getHttpServer())
      .post(`/orders/${orderOpId}/payments`)
      .set('Authorization', `Bearer ${w.customerToken}`)
      .set('Idempotency-Key', 'e2e-remed-op-1')
      .send({})
      .expect(201);
    expect(replayRes.body.initiation?.replay).toBe(true);
    expect(replayRes.body.attempts).toHaveLength(1);
    expect(replayRes.body.attempts[0].redirectUrl).toBeNull();

    // B) Mutating credentialSecretRef on MerchantAccount with existing transactions is blocked!
    const credUpdateRes = await request(app!.getHttpServer())
      .patch(`/organizations/${w.orgId}/payment-accounts/${w.acc1Id}`)
      .set('Authorization', `Bearer ${w.ownerToken}`)
      .send({ credentialSecretRef: 'E2E_SECONDARY' });
    expect([409, 422]).toContain(credUpdateRes.status);
  });

  it('prevents cross-tenant credential reference registration, probing, and usage without exposing secret existence', async () => {
    const orgA = await setupWorld();

    // Provision second independent Organization B with its own owner.
    const suffixB = randomUUID().slice(0, 8);
    const password = 'StrongPassword!123';
    const passwordHash = await hash(password);
    const ownerBId = randomUUID();
    const ownerBEmail = `pay-owner-b-${suffixB}@example.com`;
    await prisma.user.create({
      data: {
        id: ownerBId,
        email: ownerBEmail,
        passwordHash,
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
      },
    });
    createdUserIds.add(ownerBId);

    const orgBId = randomUUID();
    await prisma.organization.create({
      data: {
        id: orgBId,
        name: `Pay Org B ${suffixB}`,
        slug: `pay-org-b-${suffixB}`,
        status: 'ACTIVE',
        ownerUserId: ownerBId,
      },
    });
    createdOrgIds.add(orgBId);

    const ownerRole = await prisma.role.findFirstOrThrow({
      where: { code: 'ORGANIZATION_OWNER', definitionScope: 'SYSTEM' },
    });
    const orgBMembershipId = randomUUID();
    await prisma.organizationMembership.create({
      data: {
        id: orgBMembershipId,
        organizationId: orgBId,
        userId: ownerBId,
        status: 'ACTIVE',
      },
    });
    await prisma.roleAssignment.create({
      data: {
        id: randomUUID(),
        roleId: ownerRole.id,
        organizationMembershipId: orgBMembershipId,
      },
    });

    const ownerBToken = await loginAs(ownerBEmail, password);

    const tenantABoundRef = `TENANT_A_${suffixB.toUpperCase()}`;
    const namespacedARef = `NS_A_${suffixB.toUpperCase()}`;
    const orgANorm = orgA.orgId
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const namespacedEnvKey = `PAYMENT_CREDENTIAL_ORG_${orgANorm}__${namespacedARef}`;
    const tenantBRef = `TENANT_B_${suffixB.toUpperCase()}`;

    process.env[`PAYMENT_CREDENTIAL_${tenantABoundRef}`] = JSON.stringify({
      organizationId: orgA.orgId,
      merchantKey: 'org-a-bound-secret-key',
    });
    process.env[namespacedEnvKey] = JSON.stringify({
      merchantKey: 'org-a-ns-secret-key',
    });
    process.env[`PAYMENT_CREDENTIAL_${tenantBRef}`] = JSON.stringify({
      organizationId: orgBId,
      merchantKey: 'org-b-own-secret-key',
    });

    try {
      // 1) Probing Org A's already-claimed DB ref ('E2E_PRIMARY'), unregistered Org A JSON ref,
      //    Org A namespaced env ref, and a nonexistent ref MUST return the exact same HTTP 422 code/message!
      const probeRefs = [
        'E2E_PRIMARY',
        tenantABoundRef,
        namespacedARef,
        `NONEXISTENT_PROBE_${suffixB.toUpperCase()}`,
      ];
      for (const probeRef of probeRefs) {
        const res = await request(app!.getHttpServer())
          .post(`/organizations/${orgBId}/payment-accounts`)
          .set('Authorization', `Bearer ${ownerBToken}`)
          .send({
            provider: 'FAKE',
            displayName: 'Probe Attempt',
            environment: 'SANDBOX',
            credentialSecretRef: probeRef,
          })
          .expect(422);

        expect(res.body.code).toBe(
          'PAYMENT.MERCHANT_ACCOUNT_CREDENTIAL_UNAVAILABLE',
        );
        expect(JSON.stringify(res.body)).not.toContain('org-a');
        expect(JSON.stringify(res.body)).not.toContain('PAYMENT_CREDENTIAL_');
        expect(JSON.stringify(res.body)).not.toContain(probeRef);
      }

      // 2) Org B CAN legitimately register its own tenant-bound credential reference.
      const orgBAccountRes = await request(app!.getHttpServer())
        .post(`/organizations/${orgBId}/payment-accounts`)
        .set('Authorization', `Bearer ${ownerBToken}`)
        .send({
          provider: 'FAKE',
          displayName: 'Org B Own Fake',
          environment: 'SANDBOX',
          credentialSecretRef: tenantBRef,
        })
        .expect(201);
      expect(orgBAccountRes.body.credentialConfigured).toBe(true);

      // 3) Org B cannot update its account to hijack Org A's credential reference.
      const patchProbeRes = await request(app!.getHttpServer())
        .patch(`/organizations/${orgBId}/payment-accounts/${orgBAccountRes.body.id}`)
        .set('Authorization', `Bearer ${ownerBToken}`)
        .send({ credentialSecretRef: 'E2E_PRIMARY' })
        .expect(422);
      expect(patchProbeRes.body.code).toBe(
        'PAYMENT.MERCHANT_ACCOUNT_CREDENTIAL_UNAVAILABLE',
      );

      // 4) Legitimate Org A CAN still register its own bound & namespaced refs.
      const orgABoundRes = await request(app!.getHttpServer())
        .post(`/organizations/${orgA.orgId}/payment-accounts`)
        .set('Authorization', `Bearer ${orgA.ownerToken}`)
        .send({
          provider: 'FAKE',
          displayName: 'Org A Bound Fake',
          environment: 'SANDBOX',
          credentialSecretRef: tenantABoundRef,
        })
        .expect(201);
      expect(orgABoundRes.body.credentialConfigured).toBe(true);

      const orgANsRes = await request(app!.getHttpServer())
        .post(`/organizations/${orgA.orgId}/payment-accounts`)
        .set('Authorization', `Bearer ${orgA.ownerToken}`)
        .send({
          provider: 'FAKE',
          displayName: 'Org A Namespaced Fake',
          environment: 'SANDBOX',
          credentialSecretRef: namespacedARef,
        })
        .expect(201);
      expect(orgANsRes.body.credentialConfigured).toBe(true);
    } finally {
      delete process.env[`PAYMENT_CREDENTIAL_${tenantABoundRef}`];
      delete process.env[namespacedEnvKey];
      delete process.env[`PAYMENT_CREDENTIAL_${tenantBRef}`];
    }
  });

  it('Phase 8 (PAY-HIGH-07): supports explicit attemptId targeting on verify & reconcile endpoints and preserves historical account identity', async () => {
    const w = await setupWorld();
    const orderId = await createOrder(
      w.orgId,
      w.branchId,
      w.customerId,
      195_000n,
    );

    // 1. Initiate Attempt 1 on acc1Id -> declines/fails definitively at verify -> Payment returns to PENDING.
    const init1Res = await request(app!.getHttpServer())
      .post(`/orders/${orderId}/payments`)
      .set('Authorization', `Bearer ${w.customerToken}`)
      .set('Idempotency-Key', `e2e-p8-1-${randomUUID()}`)
      .send({ selectedMerchantAccountId: w.acc1Id })
      .expect(201);
    const att1Id = init1Res.body.attempts[0].id as string;

    fakeGateway.setScenario(att1Id, {
      verifyOutcome: {
        outcome: 'FAILED_DEFINITIVE',
        failureCode: 'DECLINED_TEMP',
        failureMessage: 'Temp bank failure',
      },
    });
    // Empty-body POST /verify works cleanly without DTO errors.
    const verifyFailRes = await request(app!.getHttpServer())
      .post(`/payments/${init1Res.body.id}/verify`)
      .set('Authorization', `Bearer ${w.customerToken}`)
      .expect(200);
    expect(verifyFailRes.body.status).toBe('PENDING');

    // 2. Customer starts Attempt 2 on acc2Id, and org switches routing default to acc2 only & deactivates acc1.
    const init2Res = await request(app!.getHttpServer())
      .post(`/orders/${orderId}/payments`)
      .set('Authorization', `Bearer ${w.customerToken}`)
      .set('Idempotency-Key', `e2e-p8-2-${randomUUID()}`)
      .send({ selectedMerchantAccountId: w.acc2Id })
      .expect(201);
    expect(init2Res.body.attempts).toHaveLength(2);

    await request(app!.getHttpServer())
      .post(`/organizations/${w.orgId}/payment-accounts/${w.acc1Id}/deactivate`)
      .set('Authorization', `Bearer ${w.ownerToken}`)
      .expect(200);

    // 3. Organization manager triggers explicit reconcile targeting historical Attempt 1 -> uses acc1Id cleanly & settles!
    fakeGateway.setScenario(att1Id, {
      inquireOutcome: {
        outcome: 'SUCCEEDED',
        providerTransactionId: init1Res.body.attempts[0].providerTransactionId,
        providerReference: 'e2e-p8-hist-ref',
        verifiedAmountInToman: 195_000,
        verifiedCurrency: 'TOMAN',
        verifiedAt: new Date(),
      },
    });
    const recRes = await request(app!.getHttpServer())
      .post(
        `/organizations/${w.orgId}/payments/${init1Res.body.id}/reconcile`,
      )
      .set('Authorization', `Bearer ${w.ownerToken}`)
      .send({ attemptId: att1Id })
      .expect(200);

    expect(recRes.body.status).toBe('SUCCEEDED');
    expect(recRes.body.succeededAttemptId).toBe(att1Id);

    // 4. Subsequent explicit /verify with { attemptId: att1Id } stays idempotent.
    const reVerifyRes = await request(app!.getHttpServer())
      .post(`/payments/${init1Res.body.id}/verify`)
      .set('Authorization', `Bearer ${w.customerToken}`)
      .send({ attemptId: att1Id })
      .expect(200);
    expect(reVerifyRes.body.status).toBe('SUCCEEDED');
    expect(reVerifyRes.body.succeededAttemptId).toBe(att1Id);
  });

  it('Phase 19: enforces dedicated anti-abuse callback throttling while allowing high-burst PSP webhook traffic', async () => {
    // 1. Burst >120 (global default) webhook requests up to 130 must NOT be throttled by default customer limit (limit is 600).
    const webhookStatuses: number[] = [];
    for (let i = 0; i < 130; i += 1) {
      const res = await request(app!.getHttpServer())
        .post('/payments/webhooks/fake')
        .send({});
      webhookStatuses.push(res.status);
    }
    expect(webhookStatuses.every((s) => s !== 429)).toBe(true);

    // 2. Customer browser callback endpoint enforces stricter per-IP throttling (limit 60 -> 61st returns 429 COMMON.RATE_LIMITED).
    let throttledRes: request.Response | null = null;
    for (let i = 0; i < 65; i += 1) {
      const res = await request(app!.getHttpServer()).get(
        '/payments/callbacks/fake',
      );
      if (res.status === 429) {
        throttledRes = res;
        break;
      }
    }
    expect(throttledRes).not.toBeNull();
    expect(throttledRes?.body.code).toBe('COMMON.RATE_LIMITED');
  });

  it('Phases 25-27: exposes redacted operational metrics, enforces RBAC on inspection vs recovery, retries verified settlement recoveries & dead outbox events, and verifies BullMQ recurring schedulers in Redis', async () => {
    const w = await setupWorld();

    // 1. Phase 27: Verify all 3 recurring BullMQ schedulers are registered in Redis on bootstrap.
    const reconQueue = app!.get<Queue>(
      getQueueToken(PAYMENT_RECONCILIATION_QUEUE),
    );
    const expQueue = app!.get<Queue>(getQueueToken(PAYMENT_EXPIRATION_QUEUE));
    const outboxQueue = app!.get<Queue>(getQueueToken(PAYMENT_OUTBOX_QUEUE));
    const [reconScheds, expScheds, outboxScheds] = await Promise.all([
      reconQueue.getJobSchedulers(),
      expQueue.getJobSchedulers(),
      outboxQueue.getJobSchedulers(),
    ]);
    expect(
      reconScheds.some(
        (s) =>
          s.key === 'payment-reconciliation-scheduler' &&
          s.name === 'reconcile-unknown-payments',
      ),
    ).toBe(true);
    expect(
      expScheds.some(
        (s) =>
          s.key === 'payment-expiration-scheduler' &&
          s.name === 'expire-due-payments',
      ),
    ).toBe(true);
    expect(
      outboxScheds.some(
        (s) =>
          s.key === 'payment-outbox-scheduler' &&
          s.name === 'dispatch-payment-outbox',
      ),
    ).toBe(true);

    // 2. Create a payment with MANUAL_REVIEW_REQUIRED settlement recovery + DEAD outbox event + MANUAL_ACTION_REQUIRED refund
    const orderId = await createOrder(
      w.orgId,
      w.branchId,
      w.customerId,
      250_000n,
    );
    const initRes = await request(app!.getHttpServer())
      .post(`/orders/${orderId}/payments`)
      .set('Authorization', `Bearer ${w.customerToken}`)
      .set('Idempotency-Key', `ops-init-${randomUUID()}`)
      .send({ selectedMerchantAccountId: w.acc1Id })
      .expect(201);
    const paymentId = initRes.body.id as string;
    const attemptId = initRes.body.attempts[0].id as string;

    const recoveryId = randomUUID();
    await prisma.paymentSettlementRecovery.create({
      data: {
        id: recoveryId,
        paymentId,
        attemptId,
        orderId,
        provider: 'FAKE',
        merchantAccountId: w.acc1Id,
        providerTransactionId: initRes.body.attempts[0].providerTransactionId,
        providerReference: 'ops-recovery-ref',
        verifiedAmountInToman: 250_000n,
        verifiedCurrency: 'TOMAN',
        verifiedAt: new Date(),
        actorType: 'PROVIDER',
        status: 'MANUAL_REVIEW_REQUIRED',
        attempts: 8,
        nextRetryAt: new Date(),
        failureCode: 'TRANSIENT_ERR',
      },
    });

    const deadOutboxId = randomUUID();
    await prisma.paymentOutboxEvent.create({
      data: {
        id: deadOutboxId,
        eventType: 'payment.test_dead',
        schemaVersion: 1,
        aggregateType: 'Payment',
        aggregateId: paymentId,
        organizationId: w.orgId,
        branchId: w.branchId,
        orderId,
        paymentId,
        payload: { paymentId },
        status: 'DEAD',
        attempts: 8,
        lastErrorCode: 'BROKER_DOWN',
        occurredAt: new Date(),
      },
    });

    // 3. RBAC check: customer and branch manager (without org-level payment read/manage) get 403!
    await request(app!.getHttpServer())
      .get(`/organizations/${w.orgId}/payment-operations/metrics`)
      .set('Authorization', `Bearer ${w.customerToken}`)
      .expect(403);
    await request(app!.getHttpServer())
      .get(`/organizations/${w.orgId}/payment-operations/metrics`)
      .set('Authorization', `Bearer ${w.branchMgrToken}`)
      .expect(403);
    await request(app!.getHttpServer())
      .post(
        `/organizations/${w.orgId}/payment-operations/settlement-recoveries/${recoveryId}/retry`,
      )
      .set('Authorization', `Bearer ${w.branchMgrToken}`)
      .send({ reason: 'Unauthorized retry' })
      .expect(403);

    // 4. Organization owner inspects metrics, recoveries, stuck refunds, and delivery backlog (no secrets exposed)
    const metricsRes = await request(app!.getHttpServer())
      .get(`/organizations/${w.orgId}/payment-operations/metrics`)
      .set('Authorization', `Bearer ${w.ownerToken}`)
      .expect(200);
    expect(metricsRes.body.settlementRecoveries.manualReviewRequired).toBe(1);
    expect(metricsRes.body.outbox.dead).toBe(1);
    expect(metricsRes.body.queues.reconciliation).not.toBeNull();
    expect(metricsRes.body.gateways).toHaveLength(2);
    expect(JSON.stringify(metricsRes.body)).not.toContain('E2E_PRIMARY');
    expect(JSON.stringify(metricsRes.body)).not.toContain(
      'e2e-primary-secret-key',
    );

    const recList = await request(app!.getHttpServer())
      .get(`/organizations/${w.orgId}/payment-operations/settlement-recoveries`)
      .set('Authorization', `Bearer ${w.ownerToken}`)
      .expect(200);
    expect(recList.body).toHaveLength(1);
    expect(recList.body[0].id).toBe(recoveryId);

    const backlogRes = await request(app!.getHttpServer())
      .get(`/organizations/${w.orgId}/payment-operations/delivery-backlog`)
      .set('Authorization', `Bearer ${w.ownerToken}`)
      .expect(200);
    expect(
      backlogRes.body.failedOutboxEvents.some(
        (e: { id: string }) => e.id === deadOutboxId,
      ),
    ).toBe(true);

    // 5. Organization owner retries persisted verified settlement recovery & requeues DEAD outbox event
    const retryRecRes = await request(app!.getHttpServer())
      .post(
        `/organizations/${w.orgId}/payment-operations/settlement-recoveries/${recoveryId}/retry`,
      )
      .set('Authorization', `Bearer ${w.ownerToken}`)
      .send({ reason: 'Confirmed DB recovered, apply verified settlement' })
      .expect(200);
    expect(retryRecRes.body.status).toBe('APPLIED');

    const paidPayment = await prisma.payment.findUniqueOrThrow({
      where: { id: paymentId },
    });
    expect(paidPayment.status).toBe('SUCCEEDED');

    const requeueRes = await request(app!.getHttpServer())
      .post(
        `/organizations/${w.orgId}/payment-operations/outbox/${deadOutboxId}/requeue`,
      )
      .set('Authorization', `Bearer ${w.ownerToken}`)
      .send({ reason: 'Requeue after outage resolved' })
      .expect(200);
    expect(requeueRes.body.status).toBe('PENDING');
  });
});
