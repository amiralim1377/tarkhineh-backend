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
import {
  COUPON_USAGE_REPOSITORY_PORT,
  type CouponUsageRepository,
} from '../../../src/contexts/promotion/application/ports/coupon-usage.repository.port.js';
import { PrismaService } from '../../../src/prisma/prisma.service.js';

const originalDatabaseUrl = process.env.DATABASE_URL;
const originalBullMqPrefix = process.env.BULLMQ_PREFIX;
const originalRateLimitKeyPrefix = process.env.RATE_LIMIT_KEY_PREFIX;

const testBullMqPrefix = `tarkhineh-order-e2e-${randomUUID()}`;
const testRateLimitKeyPrefix = `tarkhineh-order-e2e-rl-${randomUUID()}`;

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
  if (prefix !== testBullMqPrefix && prefix !== testRateLimitKeyPrefix) {
    throw new Error('Refusing to clean unrecognized E2E Redis namespace.');
  }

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
    // Ignore cleanup failures if Redis is not reachable during teardown.
  } finally {
    try {
      await redis.quit();
    } catch {
      redis.disconnect();
    }
  }
}

describe('Order Bounded Context End-to-End (HTTP E2E)', () => {
  let app: INestApplication | undefined;
  let prisma: PrismaService;

  const createdUserIds = new Set<string>();
  const createdOrgIds = new Set<string>();
  const createdOrderIds = new Set<string>();
  const createdPolicyIds = new Set<string>();
  const createdQuoteIds = new Set<string>();

  const outboundEmailProviderMock = {
    send: vi.fn().mockResolvedValue({
      providerMessageId: 'order-e2e-msg-id',
    }),
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = createTestDatabaseUrl(originalDatabaseUrl);
    process.env.BULLMQ_PREFIX = testBullMqPrefix;
    process.env.RATE_LIMIT_KEY_PREFIX = testRateLimitKeyPrefix;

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
    await prisma.$transaction((tx) => synchronizeAccessControlRegistry(tx));
  });

  afterEach(async () => {
    try {
      if (createdOrderIds.size > 0) {
        const orderIds = [...createdOrderIds];
        await prisma.outboundEmailMessage.deleteMany({
          where: { aggregateType: 'Order', aggregateId: { in: orderIds } },
        });
        await prisma.order.deleteMany({
          where: { id: { in: orderIds } },
        });
        createdOrderIds.clear();
      }

      if (createdUserIds.size > 0) {
        await prisma.order.deleteMany({
          where: { customerId: { in: [...createdUserIds] } },
        });
      }

      await prisma.cart.deleteMany({});
      await prisma.guestCartSession.deleteMany({});

      if (createdQuoteIds.size > 0) {
        await prisma.priceQuote.deleteMany({
          where: { id: { in: [...createdQuoteIds] } },
        });
        createdQuoteIds.clear();
      }

      if (createdPolicyIds.size > 0) {
        await prisma.branchPricingPolicy.deleteMany({
          where: { id: { in: [...createdPolicyIds] } },
        });
        createdPolicyIds.clear();
      }

      if (createdOrgIds.size > 0) {
        const orgIds = [...createdOrgIds];
        await prisma.order.deleteMany({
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
        await prisma.userPermissionOverride.deleteMany({
          where: { organizationMembership: { organizationId: { in: orgIds } } },
        });
        await prisma.roleAssignment.deleteMany({
          where: {
            OR: [
              { organizationMembership: { organizationId: { in: orgIds } } },
              { branchMembership: { organizationId: { in: orgIds } } },
            ],
          },
        });
        await prisma.role.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
        await prisma.branchMembership.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
        await prisma.branch.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
        await prisma.organizationMembership.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
        await prisma.organization.deleteMany({
          where: { id: { in: orgIds } },
        });
        createdOrgIds.clear();
      }

      if (createdUserIds.size > 0) {
        await prisma.authSession.deleteMany({
          where: { userId: { in: [...createdUserIds] } },
        });
        await prisma.user.deleteMany({
          where: { id: { in: [...createdUserIds] } },
        });
        createdUserIds.clear();
      }
    } finally {
      await clearTestRedisNamespace(testRateLimitKeyPrefix);
    }
  });

  afterAll(async () => {
    try {
      if (app) {
        await app.close();
      }
    } finally {
      try {
        await clearTestRedisNamespace(testBullMqPrefix);
      } finally {
        try {
          await clearTestRedisNamespace(testRateLimitKeyPrefix);
        } finally {
          restoreEnv('DATABASE_URL', originalDatabaseUrl);
          restoreEnv('BULLMQ_PREFIX', originalBullMqPrefix);
          restoreEnv('RATE_LIMIT_KEY_PREFIX', originalRateLimitKeyPrefix);
        }
      }
    }
  });

  async function createVerifiedUser(options?: {
    readonly displayName?: string;
    readonly phone?: string;
  }) {
    const email = `order-e2e-${randomUUID()}@example.com`;
    const password = 'Order-E2E-Password-123!';
    const passwordHash = await hash(password);

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        displayName: options?.displayName ?? 'Order E2E User',
        phone: options?.phone ?? null,
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
      },
      select: { id: true },
    });

    createdUserIds.add(user.id);
    return { id: user.id, email, password };
  }

  async function loginUser(email: string, password: string): Promise<string> {
    const res = await request(app!.getHttpServer())
      .post('/auth/login/email')
      .send({ email, password })
      .expect(200);

    return res.body.accessToken as string;
  }

  async function setupRestaurantScenario() {
    const owner = await createVerifiedUser({ displayName: 'Owner' });
    const branch1Manager = await createVerifiedUser({
      displayName: 'Branch1 Manager',
    });
    const customer = await createVerifiedUser({
      displayName: 'Sara Customer',
      phone: '+989121112233',
    });
    const otherCustomer = await createVerifiedUser({
      displayName: 'Other Customer',
      phone: '+989129998877',
    });

    const ownerToken = await loginUser(owner.email, owner.password);
    const branch1MgrToken = await loginUser(
      branch1Manager.email,
      branch1Manager.password,
    );
    const customerToken = await loginUser(customer.email, customer.password);
    const otherCustomerToken = await loginUser(
      otherCustomer.email,
      otherCustomer.password,
    );

    const orgRes = await request(app!.getHttpServer())
      .post('/organizations')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Tarkhineh Order E2E Org',
        slug: `order-org-${randomUUID().slice(0, 8)}`,
      })
      .expect(201);
    const orgId = orgRes.body.organizationId as string;
    createdOrgIds.add(orgId);

    const branch1Id = randomUUID();
    const branch2Id = randomUUID();
    await prisma.branch.createMany({
      data: [
        {
          id: branch1Id,
          organizationId: orgId,
          nameFa: 'شعبه سعادت‌آباد',
          nameEn: 'Saadat Abad',
          slug: `saadat-${branch1Id.slice(0, 8)}`,
          status: 'ACTIVE',
          addressFa: 'سعادت‌آباد',
          cityFa: 'تهران',
          countryCode: 'IR',
          timeZoneId: 'Asia/Tehran',
        },
        {
          id: branch2Id,
          organizationId: orgId,
          nameFa: 'شعبه ولیعصر',
          nameEn: 'Valiasr',
          slug: `valiasr-${branch2Id.slice(0, 8)}`,
          status: 'ACTIVE',
          addressFa: 'ولیعصر',
          cityFa: 'تهران',
          countryCode: 'IR',
          timeZoneId: 'Asia/Tehran',
        },
      ],
    });

    // Assign branch1Manager as BRANCH_MANAGER for branch1Id only
    const orgMemId = randomUUID();
    const branchMemId = randomUUID();
    await prisma.organizationMembership.create({
      data: {
        id: orgMemId,
        organizationId: orgId,
        userId: branch1Manager.id,
        status: 'ACTIVE',
      },
    });
    await prisma.branchMembership.create({
      data: {
        id: branchMemId,
        organizationId: orgId,
        branchId: branch1Id,
        organizationMembershipId: orgMemId,
        status: 'ACTIVE',
      },
    });
    const branchManagerRole = await prisma.role.findFirstOrThrow({
      where: { code: 'BRANCH_MANAGER', definitionScope: 'SYSTEM' },
    });
    await prisma.roleAssignment.create({
      data: {
        id: randomUUID(),
        roleId: branchManagerRole.id,
        branchMembershipId: branchMemId,
      },
    });

    const catId = randomUUID();
    await prisma.menuCategory.create({
      data: {
        id: catId,
        organizationId: orgId,
        nameFa: 'غذاهای اصلی',
        status: 'ACTIVE',
      },
    });
    await prisma.branchMenuCategory.create({
      data: {
        id: randomUUID(),
        organizationId: orgId,
        branchId: branch1Id,
        menuCategoryId: catId,
        isVisible: true,
        displayOrder: 1,
      },
    });

    const kababItemId = randomUUID();
    const drinkItemId = randomUUID();
    await prisma.menuItem.createMany({
      data: [
        {
          id: kababItemId,
          organizationId: orgId,
          nameFa: 'چلوکباب کوبیده',
          nameEn: 'Chelo Kabab',
          basePrice: 200_000n,
          status: 'ACTIVE',
        },
        {
          id: drinkItemId,
          organizationId: orgId,
          nameFa: 'دوغ محلی',
          nameEn: 'Doogh',
          basePrice: 40_000n,
          status: 'ACTIVE',
        },
      ],
    });

    const b1KababId = randomUUID();
    const b1DrinkId = randomUUID();
    await prisma.branchMenuItem.createMany({
      data: [
        {
          id: b1KababId,
          organizationId: orgId,
          branchId: branch1Id,
          menuItemId: kababItemId,
          priceOverride: 180_000n,
          status: 'ACTIVE',
          availability: 'AVAILABLE',
        },
        {
          id: b1DrinkId,
          organizationId: orgId,
          branchId: branch1Id,
          menuItemId: drinkItemId,
          status: 'ACTIVE',
          availability: 'AVAILABLE',
        },
      ],
    });

    // Configure pricing policy: 9% tax, 10_000 delivery charge (DELIVERY_ONLY, non-taxable)
    await request(app!.getHttpServer())
      .put(`/organizations/${orgId}/branches/${branch1Id}/pricing-policy`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        taxRateBps: 900,
        taxCalculationBasis: 'ITEMS_SUBTOTAL',
        roundingMode: 'HALF_UP',
        chargeRules: [
          {
            code: 'DELIVERY_FEE',
            type: 'DELIVERY',
            label: 'هزینه ارسال',
            amountInToman: 10_000,
            applicability: 'DELIVERY_ONLY',
            taxable: false,
            isEnabled: true,
          },
        ],
      })
      .expect(200);

    // Create single-use coupon SAVE20K (20_000 off ONCE_PER_ORDER, maxTotalUses: 1)
    const now = new Date();
    const startsAt = new Date(now.getTime() - 60_000).toISOString();
    const endsAt = new Date(now.getTime() + 3_600_000).toISOString();

    const promoRes = await request(app!.getHttpServer())
      .post(`/organizations/${orgId}/branches/${branch1Id}/promotions`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Single-Use Order Coupon',
        startsAt,
        endsAt,
        status: 'ENABLED',
        activationMode: 'COUPON',
        targetType: 'ORDER',
        effectType: 'FIXED_AMOUNT',
        fixedAmountInToman: 20_000,
        applicationBasis: 'ONCE_PER_ORDER',
        priority: 10,
        stackingMode: 'COMBINABLE',
      })
      .expect(201);
    const promotionId = promoRes.body.id as string;

    const couponRes = await request(app!.getHttpServer())
      .post(
        `/organizations/${orgId}/branches/${branch1Id}/promotions/coupons`,
      )
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        promotionId,
        code: 'SAVE20K',
        maxTotalUses: 1,
        maxUsesPerCustomer: 1,
        status: 'ENABLED',
      })
      .expect(201);
    const couponId = couponRes.body.id as string;

    return {
      orgId,
      branch1Id,
      branch2Id,
      kababItemId,
      b1KababId,
      b1DrinkId,
      promotionId,
      couponId,
      owner,
      ownerToken,
      branch1Manager,
      branch1MgrToken,
      customer,
      customerToken,
      otherCustomer,
      otherCustomerToken,
    };
  }

  it('runs complete checkout, historical snapshot immutability, idempotency, RBAC, and lifecycle redemption', async () => {
    const s = await setupRestaurantScenario();

    // Unauthenticated checkout must fail with 401
    await request(app!.getHttpServer())
      .post('/orders')
      .send({ fulfillmentType: 'PICKUP' })
      .expect(401);

    // Add 1x Kabab (override 180k) + 1x Doogh (40k) => subtotal = 220_000
    const cartAddRes = await request(app!.getHttpServer())
      .post('/cart/items')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({ branchMenuItemId: s.b1KababId, quantity: 1 })
      .expect(200);
    await request(app!.getHttpServer())
      .post('/cart/items')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({ branchMenuItemId: s.b1DrinkId, quantity: 1 })
      .expect(200);
    const cartId = cartAddRes.body.id as string;

    // 220_000 - 20_000 = 200_000 discounted subtotal; tax 9% = 18_000; delivery = 10_000 => total = 228_000
    const placeRes = await request(app!.getHttpServer())
      .post('/orders')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .set('Idempotency-Key', 'order-e2e-idem-1')
      .send({
        cartId,
        branchId: s.branch1Id,
        fulfillmentType: 'DELIVERY',
        deliveryAddress: {
          addressLine: 'Saadat Abad, Sarv Sq, No 8',
          city: 'Tehran',
        },
        customerNote: 'Extra sumac please',
        couponCodes: ['save20k'],
      })
      .expect(201);

    const order = placeRes.body;
    createdOrderIds.add(order.id as string);
    createdQuoteIds.add(order.pricing.pricingQuoteId as string);

    expect(order.status).toBe('PENDING');
    expect(order.sourceCartId).toBe(cartId);
    expect(order.pricing.itemsSubtotalInToman).toBe(220_000);
    expect(order.pricing.discountsTotalInToman).toBe(20_000);
    expect(order.pricing.chargesTotalInToman).toBe(10_000);
    expect(order.pricing.taxAmountInToman).toBe(18_000);
    expect(order.pricing.finalTotalInToman).toBe(228_000);
    expect(order.promotionReservationStatus).toBe('RESERVED');
    expect(order.items).toHaveLength(2);
    expect(order.items[0].nameFa).toBe('چلوکباب کوبیده');
    expect(order.items[0].effectiveUnitPriceInToman).toBe(180_000);

    // Cart was converted to this order atomically
    const convertedCart = await prisma.cart.findUnique({
      where: { id: cartId },
    });
    expect(convertedCart?.status).toBe('CONVERTED');
    expect(convertedCart?.convertedToOrderId).toBe(order.id);

    // Email outbox message was enqueued inside checkout transaction
    const placedEmails = await prisma.outboundEmailMessage.findMany({
      where: { aggregateType: 'Order', aggregateId: order.id },
    });
    expect(placedEmails).toHaveLength(1);
    expect(placedEmails[0]?.templateKey).toBe('order.status-update');

    // Coupon usage is RESERVED in Promotion DB
    const reservedUsage = await prisma.couponUsage.findFirst({
      where: { couponId: s.couponId, customerId: s.customer.id },
    });
    expect(reservedUsage?.status).toBe('RESERVED');
    expect(reservedUsage?.referenceId).toBe(order.id);

    // Idempotent replay returns identical order, conflicting payload returns 409
    const replayRes = await request(app!.getHttpServer())
      .post('/orders')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .set('Idempotency-Key', 'order-e2e-idem-1')
      .send({
        cartId,
        branchId: s.branch1Id,
        fulfillmentType: 'DELIVERY',
        deliveryAddress: {
          addressLine: 'Saadat Abad, Sarv Sq, No 8',
          city: 'Tehran',
        },
        customerNote: 'Extra sumac please',
        couponCodes: ['SAVE20K'],
      })
      .expect(201);
    expect(replayRes.body.id).toBe(order.id);

    await request(app!.getHttpServer())
      .post('/orders')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .set('Idempotency-Key', 'order-e2e-idem-1')
      .send({
        cartId,
        branchId: s.branch1Id,
        fulfillmentType: 'PICKUP',
        couponCodes: ['SAVE20K'],
      })
      .expect(409);

    // Historical Menu item price/name mutation must NOT affect already placed order!
    await prisma.menuItem.update({
      where: { id: s.kababItemId },
      data: { nameFa: 'آیتم تغییر یافته', basePrice: 999_000n },
    });
    await prisma.branchMenuItem.update({
      where: { id: s.b1KababId },
      data: { priceOverride: 999_000n, status: 'INACTIVE' },
    });

    const afterMenuMutationRes = await request(app!.getHttpServer())
      .get(`/orders/${order.id}`)
      .set('Authorization', `Bearer ${s.customerToken}`)
      .expect(200);
    expect(afterMenuMutationRes.body.items[0].nameFa).toBe('چلوکباب کوبیده');
    expect(afterMenuMutationRes.body.items[0].effectiveUnitPriceInToman).toBe(
      180_000,
    );

    // Other customer cannot view or cancel someone else's order
    await request(app!.getHttpServer())
      .get(`/orders/${order.id}`)
      .set('Authorization', `Bearer ${s.otherCustomerToken}`)
      .expect(403);
    await request(app!.getHttpServer())
      .post(`/orders/${order.id}/cancel`)
      .set('Authorization', `Bearer ${s.otherCustomerToken}`)
      .send({ reason: 'Malicious cancel' })
      .expect(403);

    // Branch1 manager can read branch1 orders, but NOT org-wide list or branch2 orders
    await request(app!.getHttpServer())
      .get(`/organizations/${s.orgId}/orders`)
      .set('Authorization', `Bearer ${s.branch1MgrToken}`)
      .expect(403);

    await request(app!.getHttpServer())
      .get(`/organizations/${s.orgId}/branches/${s.branch2Id}/orders`)
      .set('Authorization', `Bearer ${s.branch1MgrToken}`)
      .expect(403);

    const branchListRes = await request(app!.getHttpServer())
      .get(`/organizations/${s.orgId}/branches/${s.branch1Id}/orders`)
      .set('Authorization', `Bearer ${s.branch1MgrToken}`)
      .expect(200);
    expect(branchListRes.body.items).toHaveLength(1);
    expect(branchListRes.body.items[0].id).toBe(order.id);

    // Owner can list org-wide orders cleanly
    const orgListRes = await request(app!.getHttpServer())
      .get(`/organizations/${s.orgId}/orders`)
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .expect(200);
    expect(orgListRes.body.pagination.totalItems).toBe(1);

    // Branch1 manager confirms order -> REDEEMED promotion/coupon ledger
    const confirmRes = await request(app!.getHttpServer())
      .post(
        `/organizations/${s.orgId}/branches/${s.branch1Id}/orders/${order.id}/confirm`,
      )
      .set('Authorization', `Bearer ${s.branch1MgrToken}`)
      .expect(200);
    expect(confirmRes.body.status).toBe('CONFIRMED');
    expect(confirmRes.body.promotionReservationStatus).toBe('REDEEMED');

    const redeemedUsage = await prisma.couponUsage.findFirst({
      where: { couponId: s.couponId, customerId: s.customer.id },
    });
    expect(redeemedUsage?.status).toBe('REDEEMED');

    // Customer can no longer self-cancel after confirmation (409)
    await request(app!.getHttpServer())
      .post(`/orders/${order.id}/cancel`)
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({ reason: 'Changed my mind too late' })
      .expect(409);

    // Advance CONFIRMED -> PREPARING -> READY -> COMPLETED
    await request(app!.getHttpServer())
      .post(
        `/organizations/${s.orgId}/branches/${s.branch1Id}/orders/${order.id}/start-preparing`,
      )
      .set('Authorization', `Bearer ${s.branch1MgrToken}`)
      .expect(200);
    await request(app!.getHttpServer())
      .post(
        `/organizations/${s.orgId}/branches/${s.branch1Id}/orders/${order.id}/mark-ready`,
      )
      .set('Authorization', `Bearer ${s.branch1MgrToken}`)
      .expect(200);
    const completeRes = await request(app!.getHttpServer())
      .post(
        `/organizations/${s.orgId}/branches/${s.branch1Id}/orders/${order.id}/complete`,
      )
      .set('Authorization', `Bearer ${s.branch1MgrToken}`)
      .expect(200);
    expect(completeRes.body.status).toBe('COMPLETED');
    expect(completeRes.body.statusHistory).toHaveLength(5);

    // Staff cannot cancel COMPLETED order
    await request(app!.getHttpServer())
      .post(
        `/organizations/${s.orgId}/branches/${s.branch1Id}/orders/${order.id}/cancel`,
      )
      .set('Authorization', `Bearer ${s.branch1MgrToken}`)
      .send({ reason: 'Too late' })
      .expect(409);

    // Customer lists own orders
    const myOrdersRes = await request(app!.getHttpServer())
      .get('/orders?status=COMPLETED')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .expect(200);
    expect(myOrdersRes.body.items).toHaveLength(1);
    expect(myOrdersRes.body.items[0].id).toBe(order.id);
  });

  it('releases single-use coupon on customer PENDING cancel, handles expired reservation on confirm, and preserves cart on checkout failure', async () => {
    const s = await setupRestaurantScenario();

    // Add item to customer cart
    await request(app!.getHttpServer())
      .post('/cart/items')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({ branchMenuItemId: s.b1KababId, quantity: 1 })
      .expect(200);

    // Invalid fulfillment payload (DELIVERY without deliveryAddress) must preserve active cart!
    await request(app!.getHttpServer())
      .post('/orders')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        fulfillmentType: 'DELIVERY',
        couponCodes: ['SAVE20K'],
      })
      .expect(422);

    const activeCartAfterInvalid = await prisma.cart.findFirst({
      where: { customerId: s.customer.id, status: 'ACTIVE' },
    });
    expect(activeCartAfterInvalid).not.toBeNull();

    // Place valid PICKUP order holding single-use SAVE20K coupon
    const firstPlaceRes = await request(app!.getHttpServer())
      .post('/orders')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        fulfillmentType: 'PICKUP',
        couponCodes: ['SAVE20K'],
      })
      .expect(201);
    const order1 = firstPlaceRes.body;
    createdOrderIds.add(order1.id as string);
    createdQuoteIds.add(order1.pricing.pricingQuoteId as string);

    // While PENDING/RESERVED, otherCustomer cannot consume SAVE20K (maxTotalUses=1 exhausted)
    await request(app!.getHttpServer())
      .post('/cart/items')
      .set('Authorization', `Bearer ${s.otherCustomerToken}`)
      .send({ branchMenuItemId: s.b1KababId, quantity: 1 })
      .expect(200);
    await request(app!.getHttpServer())
      .post('/orders')
      .set('Authorization', `Bearer ${s.otherCustomerToken}`)
      .send({
        fulfillmentType: 'PICKUP',
        couponCodes: ['SAVE20K'],
      })
      .expect(422);

    // Customer cancels order1 while PENDING -> releases coupon SAVE20K back to pool
    const cancelRes = await request(app!.getHttpServer())
      .post(`/orders/${order1.id}/cancel`)
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({ reason: 'Changed to another dish' })
      .expect(200);
    expect(cancelRes.body.status).toBe('CANCELLED');
    expect(cancelRes.body.promotionReservationStatus).toBe('RELEASED');

    // Now customer CAN reuse released coupon SAVE20K on a fresh order
    await request(app!.getHttpServer())
      .post('/cart/items')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({ branchMenuItemId: s.b1KababId, quantity: 1 })
      .expect(200);
    const secondPlaceRes = await request(app!.getHttpServer())
      .post('/orders')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        fulfillmentType: 'PICKUP',
        couponCodes: ['SAVE20K'],
      })
      .expect(201);
    const order2 = secondPlaceRes.body;
    createdOrderIds.add(order2.id as string);
    createdQuoteIds.add(order2.pricing.pricingQuoteId as string);

    // Force promotion/coupon reservation expiration before branch confirmation
    const usageRepo = app!.get<CouponUsageRepository>(
      COUPON_USAGE_REPOSITORY_PORT,
    );
    await usageRepo.expireStaleReservations(
      new Date(Date.now() + 2 * 60 * 60 * 1000),
      100,
    );

    // Branch attempt to confirm expired-reservation order returns 409 CONFLICT without confirming
    await request(app!.getHttpServer())
      .post(
        `/organizations/${s.orgId}/branches/${s.branch1Id}/orders/${order2.id}/confirm`,
      )
      .set('Authorization', `Bearer ${s.branch1MgrToken}`)
      .expect(409);

    const stillPending = await request(app!.getHttpServer())
      .get(`/orders/${order2.id}`)
      .set('Authorization', `Bearer ${s.customerToken}`)
      .expect(200);
    expect(stillPending.body.status).toBe('PENDING');

    // Staff cancels the expired pending order cleanly (idempotent on EXPIRED promotion usages)
    const staffCancelExpired = await request(app!.getHttpServer())
      .post(
        `/organizations/${s.orgId}/branches/${s.branch1Id}/orders/${order2.id}/cancel`,
      )
      .set('Authorization', `Bearer ${s.branch1MgrToken}`)
      .send({ reason: 'Reservation window expired' })
      .expect(200);
    expect(staffCancelExpired.body.status).toBe('CANCELLED');
  });

  it('rejects stale expectedFinalTotalInToman on mid-checkout menu price change with 409 CONFLICT, releases coupon quota, and succeeds on updated total', async () => {
    const s = await setupRestaurantScenario();

    await request(app!.getHttpServer())
      .post('/cart/items')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({ branchMenuItemId: s.b1KababId, quantity: 1 })
      .expect(200);

    // Cart preview (PICKUP) with SAVE20K: 180,000 - 20,000 = 160,000; 9% tax = 14,400 -> 174,400
    const previewRes = await request(app!.getHttpServer())
      .post('/pricing/quotes/preview')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchId: s.branch1Id,
        fulfillmentType: 'PICKUP',
        couponCodes: ['SAVE20K'],
        items: [{ branchMenuItemId: s.b1KababId, quantity: 1 }],
      })
      .expect(200);
    const viewedTotal = previewRes.body.breakdown.finalTotalInToman as number;
    expect(viewedTotal).toBe(174_400);

    // Admin increases item price before customer confirms checkout -> 220,000
    // 220,000 - 20,000 = 200,000; 9% tax = 18,000 -> 218,000
    await prisma.branchMenuItem.update({
      where: { id: s.b1KababId },
      data: { priceOverride: 220_000n },
    });

    const driftRes = await request(app!.getHttpServer())
      .post('/orders')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .set('Idempotency-Key', 'drift-attempt-1')
      .send({
        fulfillmentType: 'PICKUP',
        couponCodes: ['SAVE20K'],
        expectedFinalTotalInToman: viewedTotal,
      })
      .expect(409);
    expect(driftRes.body.code).toBe('ORDER.CHECKOUT_PRICE_CHANGED');

    // Coupon reservation was compensated (still 0 active reservations) and cart remains ACTIVE
    const activeCart = await prisma.cart.findFirst({
      where: { customerId: s.customer.id, status: 'ACTIVE' },
    });
    expect(activeCart).not.toBeNull();
    const couponAfterDrift = await prisma.coupon.findUniqueOrThrow({
      where: { id: s.couponId },
    });
    expect(couponAfterDrift.reservedCount).toBe(0);

    // Customer retries with the updated server total -> 218,000 order succeeds
    const acceptedRes = await request(app!.getHttpServer())
      .post('/orders')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .set('Idempotency-Key', 'drift-attempt-2')
      .send({
        fulfillmentType: 'PICKUP',
        couponCodes: ['SAVE20K'],
        expectedFinalTotalInToman: 218_000,
      })
      .expect(201);
    createdOrderIds.add(acceptedRes.body.id as string);
    createdQuoteIds.add(acceptedRes.body.pricing.pricingQuoteId as string);
    expect(acceptedRes.body.pricing.finalTotalInToman).toBe(218_000);
  });
});
