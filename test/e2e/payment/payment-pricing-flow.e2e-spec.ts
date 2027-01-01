import 'dotenv/config';

import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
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
import { PrismaService } from '../../../src/prisma/prisma.service.js';

const originalDatabaseUrl = process.env.DATABASE_URL;
const originalBullMqPrefix = process.env.BULLMQ_PREFIX;
const originalRateLimitKeyPrefix = process.env.RATE_LIMIT_KEY_PREFIX;
const originalFlowCred = process.env.PAYMENT_CREDENTIAL_E2E_FLOW_PRIMARY;

const testBullMqPrefix = `tarkhineh-pay-flow-e2e-${randomUUID()}`;
const testRateLimitKeyPrefix = `tarkhineh-pay-flow-rl-${randomUUID()}`;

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

describe('End-to-End Menu -> Cart -> Promotion -> Pricing -> Order -> Payment -> FakeGateway Flow (HTTP E2E)', () => {
  let app: INestApplication | undefined;
  let prisma: PrismaService;
  let fakeGateway: FakePaymentGatewayAdapter;

  const createdUserIds = new Set<string>();
  const createdOrgIds = new Set<string>();
  const createdOrderIds = new Set<string>();

  const outboundEmailProviderMock = {
    send: vi.fn().mockResolvedValue({ providerMessageId: 'flow-e2e-msg-id' }),
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = createTestDatabaseUrl(originalDatabaseUrl);
    process.env.BULLMQ_PREFIX = testBullMqPrefix;
    process.env.RATE_LIMIT_KEY_PREFIX = testRateLimitKeyPrefix;
    process.env.PAYMENT_CREDENTIAL_E2E_FLOW_PRIMARY = JSON.stringify({
      merchantKey: 'e2e-flow-secret-key',
      callbackSigningSecret: 'e2e-flow-hmac-secret',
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
      await prisma.cart.deleteMany({});
      await prisma.guestCartSession.deleteMany({});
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
          await prisma.paymentCallbackInbox.deleteMany({
            where: { merchantAccountId: { in: accountIds } },
          });
        }
        await prisma.refundStatusHistory.deleteMany({
          where: { refund: { organizationId: { in: orgIds } } },
        });
        await prisma.refund.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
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
        await prisma.pricingUsageCompensation.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
        await prisma.priceQuote.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
        await prisma.couponUsage.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
        await prisma.promotionUsage.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
        await prisma.coupon.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
        await prisma.promotion.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
        await prisma.campaign.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
        await prisma.branchPricingPolicy.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
        await prisma.branchMenuItemCategory.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
        await prisma.branchMenuItem.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
        await prisma.branchMenuCategory.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
        await prisma.menuItem.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
        await prisma.menuCategory.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
        await prisma.branch.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
        await prisma.organization.deleteMany({
          where: { id: { in: orgIds } },
        });
        createdOrgIds.clear();
      }
      if (createdUserIds.size > 0) {
        await prisma.user.deleteMany({
          where: { id: { in: [...createdUserIds] } },
        });
        createdUserIds.clear();
      }
    } catch {
      // Ignore cleanup errors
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
    restoreEnv('PAYMENT_CREDENTIAL_E2E_FLOW_PRIMARY', originalFlowCred);
  });

  async function loginAs(email: string, password: string): Promise<string> {
    const res = await request(app!.getHttpServer())
      .post('/auth/login/email')
      .send({ email, password })
      .expect(200);
    return res.body.accessToken as string;
  }

  it('maintains exact Toman amount integrity from Menu -> Cart -> Coupon + Campaign -> Pricing Quote -> Order -> Payment -> FakeGateway Settlement -> Partial Refund and rejects client tampering / zero-total gateway initiation', async () => {
    const suffix = randomUUID().slice(0, 8);
    const password = 'StrongPassword!123';
    const passwordHash = await hash(password);

    const ownerId = randomUUID();
    const ownerEmail = `flow-owner-${suffix}@example.com`;
    const customerId = randomUUID();
    const customerEmail = `flow-cust-${suffix}@example.com`;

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
          id: customerId,
          email: customerEmail,
          passwordHash,
          status: 'ACTIVE',
          emailVerifiedAt: new Date(),
        },
      ],
    });
    createdUserIds.add(ownerId);
    createdUserIds.add(customerId);

    const ownerToken = await loginAs(ownerEmail, password);
    const customerToken = await loginAs(customerEmail, password);

    const orgRes = await request(app!.getHttpServer())
      .post('/organizations')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: `Flow Org ${suffix}`,
        slug: `flow-org-${suffix}`,
      })
      .expect(201);
    const orgId = orgRes.body.organizationId as string;
    createdOrgIds.add(orgId);

    const branchId = randomUUID();
    await prisma.branch.create({
      data: {
        id: branchId,
        organizationId: orgId,
        nameFa: 'شعبه ونک',
        slug: `vanak-${suffix}`,
        status: 'ACTIVE',
        addressFa: 'ونک',
        cityFa: 'تهران',
        countryCode: 'IR',
        timeZoneId: 'Asia/Tehran',
      },
    });

    // Menu hierarchy: Pizza base 200,000 overridden to 220,000; Cola base 50,000
    const pizzaCatId = randomUUID();
    const drinkCatId = randomUUID();
    await prisma.menuCategory.createMany({
      data: [
        {
          id: pizzaCatId,
          organizationId: orgId,
          nameFa: 'پیتزا',
          status: 'ACTIVE',
        },
        {
          id: drinkCatId,
          organizationId: orgId,
          nameFa: 'نوشیدنی',
          status: 'ACTIVE',
        },
      ],
    });

    const bPizzaCatId = randomUUID();
    const bDrinkCatId = randomUUID();
    await prisma.branchMenuCategory.createMany({
      data: [
        {
          id: bPizzaCatId,
          organizationId: orgId,
          branchId,
          menuCategoryId: pizzaCatId,
          isVisible: true,
          displayOrder: 1,
        },
        {
          id: bDrinkCatId,
          organizationId: orgId,
          branchId,
          menuCategoryId: drinkCatId,
          isVisible: true,
          displayOrder: 2,
        },
      ],
    });

    const pizzaItemId = randomUUID();
    const colaItemId = randomUUID();
    await prisma.menuItem.createMany({
      data: [
        {
          id: pizzaItemId,
          organizationId: orgId,
          nameFa: 'پیتزا مخصوص',
          basePrice: 200_000n,
          status: 'ACTIVE',
        },
        {
          id: colaItemId,
          organizationId: orgId,
          nameFa: 'نوشابه',
          basePrice: 50_000n,
          status: 'ACTIVE',
        },
      ],
    });

    const bPizzaId = randomUUID();
    const bColaId = randomUUID();
    await prisma.branchMenuItem.createMany({
      data: [
        {
          id: bPizzaId,
          organizationId: orgId,
          branchId,
          menuItemId: pizzaItemId,
          priceOverride: 220_000n,
          status: 'ACTIVE',
          availability: 'AVAILABLE',
        },
        {
          id: bColaId,
          organizationId: orgId,
          branchId,
          menuItemId: colaItemId,
          status: 'ACTIVE',
          availability: 'AVAILABLE',
        },
      ],
    });

    await prisma.branchMenuItemCategory.createMany({
      data: [
        {
          id: randomUUID(),
          organizationId: orgId,
          branchId,
          branchMenuItemId: bPizzaId,
          branchMenuCategoryId: bPizzaCatId,
          displayOrder: 1,
        },
        {
          id: randomUUID(),
          organizationId: orgId,
          branchId,
          branchMenuItemId: bColaId,
          branchMenuCategoryId: bDrinkCatId,
          displayOrder: 1,
        },
      ],
    });

    // Branch Pricing Policy: 9% tax on discounted items + 10,000 non-taxable DELIVERY_ONLY charge
    await request(app!.getHttpServer())
      .put(`/organizations/${orgId}/branches/${branchId}/pricing-policy`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        taxRateBps: 900,
        taxCalculationBasis: 'ITEMS_SUBTOTAL',
        roundingMode: 'HALF_UP',
        chargeRules: [
          {
            code: 'DELIVERY_FEE',
            type: 'DELIVERY',
            label: 'هزینه پیک',
            amountInToman: 10_000,
            applicability: 'DELIVERY_ONLY',
            taxable: false,
            isEnabled: true,
          },
        ],
      })
      .expect(200);

    // Campaign + Automatic Category Promotion (10% off Pizzas -> 44,000 on 440,000)
    const startsAt = new Date(Date.now() - 3600_000).toISOString();
    const endsAt = new Date(Date.now() + 86_400_000).toISOString();
    const campRes = await request(app!.getHttpServer())
      .post(`/organizations/${orgId}/promotions/campaigns`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Winter Campaign',
        scopeType: 'ALL_ORGANIZATION_BRANCHES',
        startsAt,
        endsAt,
        status: 'ENABLED',
      })
      .expect(201);

    await request(app!.getHttpServer())
      .post(`/organizations/${orgId}/promotions`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        campaignId: campRes.body.id,
        name: '10% Pizza Campaign',
        scopeType: 'ALL_ORGANIZATION_BRANCHES',
        startsAt,
        endsAt,
        status: 'ENABLED',
        activationMode: 'AUTOMATIC',
        targetType: 'CATEGORY',
        targetReferences: [
          { referenceType: 'MENU_CATEGORY', referenceId: pizzaCatId },
        ],
        effectType: 'PERCENTAGE',
        percentageBps: 1000,
        priority: 200,
        stackingMode: 'COMBINABLE',
      })
      .expect(201);

    // Coupon: FLOW40K (40,000 off orders >= 200,000)
    const couponPromoRes = await request(app!.getHttpServer())
      .post(`/organizations/${orgId}/promotions`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Flow 40k Off',
        scopeType: 'ALL_ORGANIZATION_BRANCHES',
        startsAt,
        endsAt,
        status: 'ENABLED',
        activationMode: 'COUPON',
        targetType: 'ORDER',
        effectType: 'FIXED_AMOUNT',
        fixedAmountInToman: 40_000,
        applicationBasis: 'ONCE_PER_ORDER',
        minOrderSubtotalInToman: 200_000,
        priority: 100,
        stackingMode: 'COMBINABLE',
      })
      .expect(201);

    await request(app!.getHttpServer())
      .post(`/organizations/${orgId}/promotions/coupons`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        promotionId: couponPromoRes.body.id,
        code: 'FLOW40K',
      })
      .expect(201);

    // Configure Merchant Account (FAKE) & Routing Policy
    const accRes = await request(app!.getHttpServer())
      .post(`/organizations/${orgId}/payment-accounts`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        provider: 'FAKE',
        displayName: 'Flow Fake Gateway',
        environment: 'SANDBOX',
        credentialSecretRef: 'E2E_FLOW_PRIMARY',
      })
      .expect(201);

    await request(app!.getHttpServer())
      .put(`/organizations/${orgId}/payment-routing`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        selectionMode: 'AUTOMATIC',
        entries: [
          {
            merchantAccountId: accRes.body.id,
            priority: 1,
            customerSelectable: false,
            automaticEligible: true,
            enabled: true,
          },
        ],
      })
      .expect(200);

    // 1. Step Menu -> Read authoritative public menu category & item prices
    const menuRes = await request(app!.getHttpServer())
      .get(`/organizations/${orgId}/branches/${branchId}/menu`)
      .expect(200);
    expect(menuRes.body.categories).toHaveLength(2);

    const pizzaCatItemsRes = await request(app!.getHttpServer())
      .get(
        `/organizations/${orgId}/branches/${branchId}/menu/categories/${bPizzaCatId}/items`,
      )
      .expect(200);
    const drinkCatItemsRes = await request(app!.getHttpServer())
      .get(
        `/organizations/${orgId}/branches/${branchId}/menu/categories/${bDrinkCatId}/items`,
      )
      .expect(200);
    const pizzaEntry = (
      pizzaCatItemsRes.body.items as Array<{
        branchMenuItemId: string;
        priceInToman: number;
      }>
    ).find((i) => i.branchMenuItemId === bPizzaId);
    const colaEntry = (
      drinkCatItemsRes.body.items as Array<{
        branchMenuItemId: string;
        priceInToman: number;
      }>
    ).find((i) => i.branchMenuItemId === bColaId);
    expect(pizzaEntry?.priceInToman).toBe(220_000);
    expect(colaEntry?.priceInToman).toBe(50_000);

    // 2. Step Cart -> Add 2 Pizzas + 2 Colas and view Cart summary
    await request(app!.getHttpServer())
      .post('/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ branchMenuItemId: bPizzaId, quantity: 2 })
      .expect(200);
    await request(app!.getHttpServer())
      .post('/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ branchMenuItemId: bColaId, quantity: 2 })
      .expect(200);

    const cartRes = await request(app!.getHttpServer())
      .get('/cart')
      .set('Authorization', `Bearer ${customerToken}`)
      .query({ branchId })
      .expect(200);
    // Gross subtotal = 2*220,000 + 2*50,000 = 540,000; auto 10% pizza = 44,000 -> 496,000
    expect(cartRes.body.pricing.subtotalInToman).toBe(540_000);
    expect(cartRes.body.pricing.discountsTotalInToman).toBe(44_000);
    expect(cartRes.body.pricing.discountedSubtotalInToman).toBe(496_000);

    // 3. Step Promotion + Pricing Preview for DELIVERY with coupon 'flow40k'
    const quotePreviewRes = await request(app!.getHttpServer())
      .post('/pricing/quotes/preview')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        branchId,
        fulfillmentType: 'DELIVERY',
        couponCodes: ['flow40k'],
        items: [
          { branchMenuItemId: bPizzaId, quantity: 2 },
          { branchMenuItemId: bColaId, quantity: 2 },
        ],
      })
      .expect(200);
    const previewBreakdown = quotePreviewRes.body.breakdown;
    expect(previewBreakdown.itemsSubtotalInToman).toBe(540_000);
    expect(previewBreakdown.lineDiscountsTotalInToman).toBe(44_000);
    expect(previewBreakdown.orderDiscountsTotalInToman).toBe(40_000);
    expect(previewBreakdown.discountsTotalInToman).toBe(84_000);
    expect(previewBreakdown.discountedItemsSubtotalInToman).toBe(456_000);
    expect(previewBreakdown.tax.taxAmountInToman).toBe(41_040);
    expect(previewBreakdown.chargesTotalInToman).toBe(10_000);
    expect(previewBreakdown.finalTotalInToman).toBe(507_040);

    // 4. Step Checkout -> Place Order expecting exact preview final total
    const orderRes = await request(app!.getHttpServer())
      .post('/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', `flow-order-${suffix}`)
      .send({
        fulfillmentType: 'DELIVERY',
        deliveryAddress: { addressLine: 'Vanak Sq, No. 10' },
        contactName: 'Flow Customer',
        contactPhone: '+989121234567',
        couponCodes: ['flow40k'],
        expectedFinalTotalInToman: previewBreakdown.finalTotalInToman,
      })
      .expect(201);
    const orderId = orderRes.body.id as string;
    createdOrderIds.add(orderId);

    expect(orderRes.body.pricing.itemsSubtotalInToman).toBe(540_000);
    expect(orderRes.body.pricing.discountsTotalInToman).toBe(84_000);
    expect(orderRes.body.pricing.taxAmountInToman).toBe(41_040);
    expect(orderRes.body.pricing.chargesTotalInToman).toBe(10_000);
    expect(orderRes.body.pricing.finalTotalInToman).toBe(507_040);

    // 5. Reject client-supplied payment amounts at boundary
    await request(app!.getHttpServer())
      .post(`/orders/${orderId}/payments`)
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', `flow-tamper-${suffix}`)
      .send({ amountInToman: 1000 })
      .expect(400);

    // 6. Step Payment Initiation -> FakeGateway receives exact 507,040 Toman
    const payInitRes = await request(app!.getHttpServer())
      .post(`/orders/${orderId}/payments`)
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', `flow-pay-${suffix}`)
      .send({})
      .expect(201);
    expect(payInitRes.body.payableAmountInToman).toBe(507_040);
    const paymentId = payInitRes.body.id as string;
    const attempt = payInitRes.body.attempts[0];
    expect(attempt.amountInToman).toBe(507_040);

    const redirectUrl = new URL(attempt.redirectUrl as string);
    const txId = redirectUrl.searchParams.get('txId')!;
    const cbToken = redirectUrl.searchParams.get('token')!;

    // 7. FakeGateway Callback -> Server-side Verification -> Settled 507,040 Toman
    const settleRes = await request(app!.getHttpServer())
      .get('/payments/callbacks/fake')
      .query({ attemptId: attempt.id, txId, token: cbToken })
      .expect(200);
    expect(settleRes.body.status).toBe('SUCCEEDED');

    const settledPayment = await request(app!.getHttpServer())
      .get(`/orders/${orderId}/payment`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(settledPayment.body.payableAmountInToman).toBe(507_040);
    expect(settledPayment.body.refundedAmountInToman).toBe(0);
    expect(settledPayment.body.remainingRefundableAmountInToman).toBe(507_040);

    const orderAfterSettle = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
    });
    expect(orderAfterSettle.paymentStatus).toBe('PAID');
    expect(orderAfterSettle.finalTotalInToman).toBe(507_040n);

    // 8. Partial Refund against exact settled obligation (107,040 refunded, 400,000 remaining; 400,001 rejected)
    const refundReqRes = await request(app!.getHttpServer())
      .post(`/organizations/${orgId}/payments/${paymentId}/refunds`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('Idempotency-Key', `flow-rfd-1-${suffix}`)
      .send({ amountInToman: 107_040, reason: 'Partial adjustment' })
      .expect(201);

    const approveRes = await request(app!.getHttpServer())
      .post(`/organizations/${orgId}/refunds/${refundReqRes.body.id}/approve`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ note: 'Approved' })
      .expect(200);
    expect(approveRes.body.status).toBe('SUCCEEDED');

    await request(app!.getHttpServer())
      .post(`/organizations/${orgId}/payments/${paymentId}/refunds`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('Idempotency-Key', `flow-rfd-excess-${suffix}`)
      .send({ amountInToman: 400_001, reason: 'Over refund attempt' })
      .expect(422);

    // 9. Zero-total Order boundary (OPEN-05): 100% coupon discount leaves finalTotal = 0 -> rejected by online gateway initiation (422)
    await request(app!.getHttpServer())
      .put(`/organizations/${orgId}/branches/${branchId}/pricing-policy`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        taxRateBps: 0,
        taxCalculationBasis: 'ITEMS_SUBTOTAL',
        roundingMode: 'HALF_UP',
        chargeRules: [],
      })
      .expect(200);

    const freePromoRes = await request(app!.getHttpServer())
      .post(`/organizations/${orgId}/promotions`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Free Cola 50k',
        scopeType: 'ALL_ORGANIZATION_BRANCHES',
        startsAt,
        endsAt,
        status: 'ENABLED',
        activationMode: 'COUPON',
        targetType: 'ORDER',
        effectType: 'FIXED_AMOUNT',
        fixedAmountInToman: 50_000,
        applicationBasis: 'ONCE_PER_ORDER',
        priority: 300,
        stackingMode: 'EXCLUSIVE',
      })
      .expect(201);
    await request(app!.getHttpServer())
      .post(`/organizations/${orgId}/promotions/coupons`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        promotionId: freePromoRes.body.id,
        code: 'FREECOLA',
      })
      .expect(201);

    await request(app!.getHttpServer())
      .post('/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ branchMenuItemId: bColaId, quantity: 1 })
      .expect(200);

    const zeroOrderRes = await request(app!.getHttpServer())
      .post('/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', `flow-zero-${suffix}`)
      .send({
        fulfillmentType: 'PICKUP',
        contactName: 'Flow Customer',
        contactPhone: '+989121234567',
        couponCodes: ['FREECOLA'],
      })
      .expect(201);
    createdOrderIds.add(zeroOrderRes.body.id as string);
    expect(zeroOrderRes.body.pricing.finalTotalInToman).toBe(0);

    const zeroPayRes = await request(app!.getHttpServer())
      .post(`/orders/${zeroOrderRes.body.id}/payments`)
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', `flow-zero-pay-${suffix}`)
      .send({})
      .expect(422);
    expect(zeroPayRes.body.code).toBe('PAYMENT.ORDER_NOT_ELIGIBLE');
  });
});
