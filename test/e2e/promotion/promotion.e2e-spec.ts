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
import { PrismaService } from '../../../src/prisma/prisma.service.js';

const originalDatabaseUrl = process.env.DATABASE_URL;
const originalBullMqPrefix = process.env.BULLMQ_PREFIX;
const originalRateLimitKeyPrefix = process.env.RATE_LIMIT_KEY_PREFIX;

const testBullMqPrefix = `tarkhineh-promotion-e2e-${randomUUID()}`;
const testRateLimitKeyPrefix = `tarkhineh-promotion-e2e-rl-${randomUUID()}`;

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

function restoreEnvironmentVariable(
  name: string,
  originalValue: string | undefined,
): void {
  if (originalValue === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = originalValue;
  }
}

async function clearTestRedisNamespace(prefix: string): Promise<void> {
  if (prefix !== testBullMqPrefix && prefix !== testRateLimitKeyPrefix) {
    throw new Error('Refusing to clean an unrecognized E2E Redis namespace.');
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
    // Ignore cleanup errors if Redis is not reachable during teardown.
  } finally {
    try {
      await redis.quit();
    } catch {
      redis.disconnect();
    }
  }
}

describe('Promotion Bounded Context & Pricing Integration (E2E)', () => {
  let app: INestApplication | undefined;
  let prisma: PrismaService;

  const createdUserIds = new Set<string>();
  const createdOrgIds = new Set<string>();
  const createdPolicyIds = new Set<string>();
  const createdQuoteIds = new Set<string>();

  const outboundEmailProviderMock = {
    send: vi.fn().mockResolvedValue({
      providerMessageId: 'e2e-provider-message-id',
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
        await prisma.couponUsage.deleteMany({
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
          restoreEnvironmentVariable('DATABASE_URL', originalDatabaseUrl);
          restoreEnvironmentVariable('BULLMQ_PREFIX', originalBullMqPrefix);
          restoreEnvironmentVariable(
            'RATE_LIMIT_KEY_PREFIX',
            originalRateLimitKeyPrefix,
          );
        }
      }
    }
  });

  async function createVerifiedUser() {
    const email = `promo-user-${randomUUID()}@example.com`;
    const password = 'Promo-E2E-Password-123!';
    const passwordHash = await hash(password);

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        displayName: 'Promo User',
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
    const owner = await createVerifiedUser();
    const branch1Manager = await createVerifiedUser();
    const customer = await createVerifiedUser();
    const outsider = await createVerifiedUser();

    const ownerToken = await loginUser(owner.email, owner.password);
    const branch1MgrToken = await loginUser(
      branch1Manager.email,
      branch1Manager.password,
    );
    const customerToken = await loginUser(customer.email, customer.password);
    const outsiderToken = await loginUser(outsider.email, outsider.password);

    const orgRes = await request(app!.getHttpServer())
      .post('/organizations')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Tarkhineh Promotion Org',
        slug: `promo-org-${randomUUID().slice(0, 8)}`,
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
          nameFa: 'شعبه تهران',
          nameEn: 'Tehran',
          slug: `tehran-${branch1Id.slice(0, 8)}`,
          status: 'ACTIVE',
          addressFa: 'تهران',
          cityFa: 'تهران',
          countryCode: 'IR',
          timeZoneId: 'Asia/Tehran',
        },
        {
          id: branch2Id,
          organizationId: orgId,
          nameFa: 'شعبه کرج',
          nameEn: 'Karaj',
          slug: `karaj-${branch2Id.slice(0, 8)}`,
          status: 'ACTIVE',
          addressFa: 'کرج',
          cityFa: 'کرج',
          countryCode: 'IR',
          timeZoneId: 'Asia/Tehran',
        },
      ],
    });

    // Assign branch1Manager as BRANCH_MANAGER on branch1Id only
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

    // Menu categories & items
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

    const b1PizzaCatId = randomUUID();
    const b1DrinkCatId = randomUUID();
    await prisma.branchMenuCategory.createMany({
      data: [
        {
          id: b1PizzaCatId,
          organizationId: orgId,
          branchId: branch1Id,
          menuCategoryId: pizzaCatId,
          isVisible: true,
          displayOrder: 1,
        },
        {
          id: b1DrinkCatId,
          organizationId: orgId,
          branchId: branch1Id,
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

    const b1PizzaId = randomUUID();
    const b1ColaId = randomUUID();
    await prisma.branchMenuItem.createMany({
      data: [
        {
          id: b1PizzaId,
          organizationId: orgId,
          branchId: branch1Id,
          menuItemId: pizzaItemId,
          status: 'ACTIVE',
          availability: 'AVAILABLE',
        },
        {
          id: b1ColaId,
          organizationId: orgId,
          branchId: branch1Id,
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
          branchId: branch1Id,
          branchMenuItemId: b1PizzaId,
          branchMenuCategoryId: b1PizzaCatId,
          displayOrder: 1,
        },
        {
          id: randomUUID(),
          organizationId: orgId,
          branchId: branch1Id,
          branchMenuItemId: b1ColaId,
          branchMenuCategoryId: b1DrinkCatId,
          displayOrder: 1,
        },
      ],
    });

    // Configure 9% tax pricing policy on branch1
    const policyRes = await request(app!.getHttpServer())
      .put(`/organizations/${orgId}/branches/${branch1Id}/pricing-policy`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        taxRateBps: 900,
        taxCalculationBasis: 'ITEMS_SUBTOTAL',
        roundingMode: 'HALF_UP',
        chargeRules: [],
      })
      .expect(200);
    createdPolicyIds.add(policyRes.body.id as string);

    return {
      orgId,
      branch1Id,
      branch2Id,
      pizzaCatId,
      pizzaItemId,
      b1PizzaId,
      b1ColaId,
      ownerToken,
      branch1MgrToken,
      customerToken,
      outsiderToken,
    };
  }

  it('enforces multi-tenant and branch ownership authorization while allowing org and branch marketing lifecycles', async () => {
    const s = await setupRestaurantScenario();
    const startsAt = new Date(Date.now() - 3600_000).toISOString();
    const endsAt = new Date(Date.now() + 86_400_000).toISOString();

    // Owner creates org campaign targeting branch1 & branch2
    const orgCampaignRes = await request(app!.getHttpServer())
      .post(`/organizations/${s.orgId}/promotions/campaigns`)
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .send({
        name: 'Festival',
        scopeType: 'SELECTED_BRANCHES',
        selectedBranchIds: [s.branch1Id, s.branch2Id],
        startsAt,
        endsAt,
        status: 'ENABLED',
      })
      .expect(201);
    const orgCampaignId = orgCampaignRes.body.id as string;

    // Route ordering verify: list campaigns & list coupons do NOT get captured by :promotionId
    await request(app!.getHttpServer())
      .get(`/organizations/${s.orgId}/promotions/campaigns`)
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .expect(200);
    await request(app!.getHttpServer())
      .get(`/organizations/${s.orgId}/promotions/coupons`)
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .expect(200);

    // Branch 1 manager CANNOT create org campaign or access org campaign or branch 2 campaign
    await request(app!.getHttpServer())
      .post(`/organizations/${s.orgId}/promotions/campaigns`)
      .set('Authorization', `Bearer ${s.branch1MgrToken}`)
      .send({
        name: 'Rogue Org Campaign',
        scopeType: 'ALL_ORGANIZATION_BRANCHES',
        startsAt,
        endsAt,
      })
      .expect(403);

    await request(app!.getHttpServer())
      .get(`/organizations/${s.orgId}/promotions/campaigns/${orgCampaignId}`)
      .set('Authorization', `Bearer ${s.branch1MgrToken}`)
      .expect(403);

    await request(app!.getHttpServer())
      .post(
        `/organizations/${s.orgId}/branches/${s.branch2Id}/promotions/campaigns`,
      )
      .set('Authorization', `Bearer ${s.branch1MgrToken}`)
      .send({
        name: 'Cross-Branch Attempt',
        startsAt,
        endsAt,
      })
      .expect(403);

    // Outsider denied
    await request(app!.getHttpServer())
      .get(`/organizations/${s.orgId}/promotions/campaigns/${orgCampaignId}`)
      .set('Authorization', `Bearer ${s.outsiderToken}`)
      .expect(403);

    // Branch 1 manager CAN create branch 1 campaign, promotion, and branch coupon
    const branchCampRes = await request(app!.getHttpServer())
      .post(
        `/organizations/${s.orgId}/branches/${s.branch1Id}/promotions/campaigns`,
      )
      .set('Authorization', `Bearer ${s.branch1MgrToken}`)
      .send({
        name: 'Tehran Lunch',
        startsAt,
        endsAt,
        status: 'ENABLED',
      })
      .expect(201);
    expect(branchCampRes.body.ownerBranchId).toBe(s.branch1Id);

    const branchPromoRes = await request(app!.getHttpServer())
      .post(`/organizations/${s.orgId}/branches/${s.branch1Id}/promotions`)
      .set('Authorization', `Bearer ${s.branch1MgrToken}`)
      .send({
        campaignId: branchCampRes.body.id,
        name: 'Tehran 10% Drink',
        startsAt,
        endsAt,
        status: 'ENABLED',
        activationMode: 'COUPON',
        targetType: 'ORDER',
        effectType: 'PERCENTAGE',
        percentageBps: 1000,
        stackingMode: 'COMBINABLE',
      })
      .expect(201);
    expect(branchPromoRes.body.ownerBranchId).toBe(s.branch1Id);

    // Spoofing extra client fields like ownerBranchId is blocked by forbidNonWhitelisted
    await request(app!.getHttpServer())
      .post(`/organizations/${s.orgId}/branches/${s.branch1Id}/promotions`)
      .set('Authorization', `Bearer ${s.branch1MgrToken}`)
      .send({
        name: 'Spoofed Field',
        startsAt,
        endsAt,
        activationMode: 'AUTOMATIC',
        targetType: 'ORDER',
        effectType: 'PERCENTAGE',
        percentageBps: 1000,
        stackingMode: 'COMBINABLE',
        ownerBranchId: s.branch2Id,
      })
      .expect(400);

    const branchCouponRes = await request(app!.getHttpServer())
      .post(
        `/organizations/${s.orgId}/branches/${s.branch1Id}/promotions/coupons`,
      )
      .set('Authorization', `Bearer ${s.branch1MgrToken}`)
      .send({
        promotionId: branchPromoRes.body.id,
        code: 'tehran10',
      })
      .expect(201);
    expect(branchCouponRes.body.code).toBe('TEHRAN10');

    await request(app!.getHttpServer())
      .get(
        `/organizations/${s.orgId}/promotions/coupons/${branchCouponRes.body.id}/usage`,
      )
      .set('Authorization', `Bearer ${s.branch1MgrToken}`)
      .expect(200);
  });

  it('integrates Automatic Category Promotion + Customer Coupon + Tax + Cart Preview + Historical Immutable PriceQuote Snapshots without consuming coupon during preview', async () => {
    const s = await setupRestaurantScenario();
    const startsAt = new Date(Date.now() - 3600_000).toISOString();
    const endsAt = new Date(Date.now() + 86_400_000).toISOString();

    // 1. Automatic Category promotion: 20% off Pizzas (priority 200)
    const pizzaPromoRes = await request(app!.getHttpServer())
      .post(`/organizations/${s.orgId}/promotions`)
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .send({
        name: '20% Off All Pizzas',
        scopeType: 'ALL_ORGANIZATION_BRANCHES',
        startsAt,
        endsAt,
        status: 'ENABLED',
        activationMode: 'AUTOMATIC',
        targetType: 'CATEGORY',
        targetReferences: [
          { referenceType: 'MENU_CATEGORY', referenceId: s.pizzaCatId },
        ],
        effectType: 'PERCENTAGE',
        percentageBps: 2000,
        priority: 200,
        stackingMode: 'COMBINABLE',
      })
      .expect(201);

    // 2. Standalone Coupon Order Promotion: 50,000 Toman off orders >= 200,000 Toman (priority 100, customer limit 1)
    const orderPromoRes = await request(app!.getHttpServer())
      .post(`/organizations/${s.orgId}/promotions`)
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .send({
        name: 'Welcome 50k Off',
        scopeType: 'ALL_ORGANIZATION_BRANCHES',
        startsAt,
        endsAt,
        status: 'ENABLED',
        activationMode: 'COUPON',
        targetType: 'ORDER',
        effectType: 'FIXED_AMOUNT',
        fixedAmountInToman: 50_000,
        applicationBasis: 'ONCE_PER_ORDER',
        minOrderSubtotalInToman: 200_000,
        priority: 100,
        stackingMode: 'COMBINABLE',
        maxApplicationsPerCustomer: 1,
      })
      .expect(201);

    const couponRes = await request(app!.getHttpServer())
      .post(`/organizations/${s.orgId}/promotions/coupons`)
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .send({
        promotionId: orderPromoRes.body.id,
        code: 'welcome50',
        maxTotalUses: 50,
        maxUsesPerCustomer: 1,
      })
      .expect(201);

    // Cart item: 2 Pizzas (400,000) + 2 Colas (100,000) = 500,000 gross
    // Auto 20% off Pizzas = 80,000 -> post-line = 420,000
    // Coupon WELCOME50 = 50,000 -> discounted subtotal = 370,000
    // Tax 9% of 370,000 = 33,300 -> finalTotal = 403,300

    // Guest validation of per-customer-limited coupon requires authentication
    const guestValRes = await request(app!.getHttpServer())
      .post('/promotions/coupons/validate')
      .send({
        branchId: s.branch1Id,
        code: 'welcome50',
        items: [{ branchMenuItemId: s.b1PizzaId, quantity: 2 }],
      })
      .expect(200);
    expect(guestValRes.body.coupon.isValid).toBe(false);
    expect(guestValRes.body.coupon.rejectionReason).toBe(
      'CUSTOMER_AUTHENTICATION_REQUIRED',
    );

    // Customer preview via /promotions/evaluate
    const evalRes = await request(app!.getHttpServer())
      .post('/promotions/evaluate')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchId: s.branch1Id,
        fulfillmentType: 'DELIVERY',
        couponCodes: ['WELCOME50'],
        items: [
          { branchMenuItemId: s.b1PizzaId, quantity: 2 },
          { branchMenuItemId: s.b1ColaId, quantity: 2 },
        ],
      })
      .expect(200);
    expect(evalRes.body.eligibleDiscounts).toHaveLength(2);
    expect(evalRes.body.couponOutcomes[0].applied).toBe(true);

    // Pricing preview
    const previewRes = await request(app!.getHttpServer())
      .post('/pricing/quotes/preview')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchId: s.branch1Id,
        fulfillmentType: 'DELIVERY',
        couponCodes: ['WELCOME50'],
        items: [
          { branchMenuItemId: s.b1PizzaId, quantity: 2 },
          { branchMenuItemId: s.b1ColaId, quantity: 2 },
        ],
      })
      .expect(200);
    expect(previewRes.body.breakdown.itemsSubtotalInToman).toBe(500_000);
    expect(previewRes.body.breakdown.lineDiscountsTotalInToman).toBe(80_000);
    expect(previewRes.body.breakdown.orderDiscountsTotalInToman).toBe(50_000);
    expect(previewRes.body.breakdown.discountsTotalInToman).toBe(130_000);
    expect(previewRes.body.breakdown.discountedItemsSubtotalInToman).toBe(
      370_000,
    );
    expect(previewRes.body.breakdown.tax.taxAmountInToman).toBe(33_300);
    expect(previewRes.body.breakdown.finalTotalInToman).toBe(403_300);

    // Verify preview did NOT consume coupon quota!
    const usageCheckRes = await request(app!.getHttpServer())
      .get(
        `/organizations/${s.orgId}/promotions/coupons/${couponRes.body.id}/usage`,
      )
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .expect(200);
    expect(usageCheckRes.body.coupon.reservedCount).toBe(0);
    expect(usageCheckRes.body.coupon.redeemedCount).toBe(0);

    // Issue authoritative quote & verify historical snapshot immutability
    const issuedRes = await request(app!.getHttpServer())
      .post('/pricing/quotes')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchId: s.branch1Id,
        purpose: 'ORDER_CHECKOUT',
        fulfillmentType: 'DELIVERY',
        couponCodes: ['WELCOME50'],
        items: [
          { branchMenuItemId: s.b1PizzaId, quantity: 2 },
          { branchMenuItemId: s.b1ColaId, quantity: 2 },
        ],
      })
      .expect(201);
    const quoteId = issuedRes.body.quoteId as string;
    createdQuoteIds.add(quoteId);
    expect(issuedRes.body.breakdown.finalTotalInToman).toBe(403_300);
    expect(issuedRes.body.breakdown.appliedPromotions).toHaveLength(2);

    // Now owner pauses & edits both promotions -> historical PriceQuote snapshot MUST NOT change!
    await request(app!.getHttpServer())
      .patch(`/organizations/${s.orgId}/promotions/${pizzaPromoRes.body.id}`)
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .send({ name: 'Renamed Promo', percentageBps: 500 })
      .expect(200);
    await request(app!.getHttpServer())
      .post(`/organizations/${s.orgId}/promotions/${pizzaPromoRes.body.id}/pause`)
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .expect(200);

    const historicalQuoteRes = await request(app!.getHttpServer())
      .get(`/pricing/quotes/${quoteId}`)
      .set('Authorization', `Bearer ${s.customerToken}`)
      .expect(200);
    expect(historicalQuoteRes.body.breakdown.finalTotalInToman).toBe(403_300);
    expect(
      historicalQuoteRes.body.breakdown.appliedPromotions[0].promotionName,
    ).toBe('20% Off All Pizzas');
    expect(
      historicalQuoteRes.body.breakdown.appliedPromotions[0].percentageBps,
    ).toBe(2000);

    // Also verify Cart reflects automatic promotion seamlessly
    const cartRes = await request(app!.getHttpServer())
      .post('/cart/items')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchMenuItemId: s.b1PizzaId,
        quantity: 1,
      })
      .expect(200);
    // Notice we paused pizzaPromo above, so let's re-enable it or observe cart subtotal before/after:
    // Re-enable pizzaPromo and fetch Cart to see automatic 20% off (40,000 off 200,000 -> 160,000 + 9% tax 14,400 = 174,400)
    await request(app!.getHttpServer())
      .post(
        `/organizations/${s.orgId}/promotions/${pizzaPromoRes.body.id}/enable`,
      )
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .expect(200);

    const updatedCartRes = await request(app!.getHttpServer())
      .get('/cart')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .expect(200);
    expect(cartRes.body.branchId).toBe(s.branch1Id);
    expect(updatedCartRes.body.pricing.subtotalInToman).toBe(200_000);
    expect(updatedCartRes.body.pricing.discountsTotalInToman).toBe(10_000);
    expect(updatedCartRes.body.pricing.discountedSubtotalInToman).toBe(190_000);
    expect(updatedCartRes.body.pricing.totalInToman).toBe(207_100);
    expect(updatedCartRes.body.pricing.appliedPromotions[0].promotionName).toBe(
      'Renamed Promo',
    );
  });
});
