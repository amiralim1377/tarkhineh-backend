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
import { PRICE_QUOTE_REPOSITORY_PORT } from '../../../src/contexts/pricing/application/ports/price-quote.repository.port.js';
import { PRICING_PROMOTION_EVALUATION_PORT } from '../../../src/contexts/pricing/application/ports/pricing-promotion-evaluation.port.js';
import { PricingCompensationRecoveryService } from '../../../src/contexts/pricing/application/services/pricing-compensation-recovery.service.js';
import { PromotionUsageExpirationService } from '../../../src/contexts/promotion/application/services/promotion-usage-expiration.service.js';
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

    // Guest validation of per-customer-limited coupon requires authentication & rejects financial fields cleanly
    await request(app!.getHttpServer())
      .post('/promotions/evaluate')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchId: s.branch1Id,
        items: [{ branchMenuItemId: s.b1PizzaId, quantity: 2 }],
      })
      .expect(404);

    const guestValRes = await request(app!.getHttpServer())
      .post('/promotions/coupons/validate')
      .send({
        branchId: s.branch1Id,
        code: 'welcome50',
      })
      .expect(200);
    expect(guestValRes.body.isValid).toBe(false);
    expect(guestValRes.body.rejectionReason).toBe(
      'CUSTOMER_AUTHENTICATION_REQUIRED',
    );
    expect(guestValRes.body.promotion).toBeNull();
    expect(guestValRes.body.couponId).toBeUndefined();
    expect(guestValRes.body.promotionId).toBeUndefined();

    // Oracle resistance: non-existent code collapses identically to COUPON_NOT_APPLICABLE
    const unknownValRes = await request(app!.getHttpServer())
      .post('/promotions/coupons/validate')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchId: s.branch1Id,
        code: 'DOESNOTEXIST99',
      })
      .expect(200);
    expect(unknownValRes.body.isValid).toBe(false);
    expect(unknownValRes.body.rejectionReason).toBe('COUPON_NOT_APPLICABLE');

    // Authenticated coupon validation returns safe summary with zero internal fields
    const authValRes = await request(app!.getHttpServer())
      .post('/promotions/coupons/validate')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchId: s.branch1Id,
        code: ' welcome50 ',
        fulfillmentType: 'DELIVERY',
      })
      .expect(200);
    expect(authValRes.body.isValid).toBe(true);
    expect(authValRes.body.normalizedCode).toBe('WELCOME50');
    expect(authValRes.body.promotion.title).toBe('Welcome 50k Off');
    expect(authValRes.body.promotion.id).toBeUndefined();
    expect(authValRes.body.promotion.priority).toBeUndefined();
    expect(authValRes.body.promotion.stackingMode).toBeUndefined();
    expect(authValRes.body.promotion.maxDiscountAmountInToman).toBeUndefined();

    // Guest unauthenticated cart preview via Pricing applies Automatic promos & never creates usage records
    const guestPreviewRes = await request(app!.getHttpServer())
      .post('/pricing/quotes/preview')
      .send({
        branchId: s.branch1Id,
        fulfillmentType: 'DELIVERY',
        items: [{ branchMenuItemId: s.b1PizzaId, quantity: 1 }],
      })
      .expect(200);
    expect(guestPreviewRes.body.breakdown.discountsTotalInToman).toBe(40_000);
    expect(guestPreviewRes.body.breakdown.appliedPromotions[0].title).toBe(
      '20% Off All Pizzas',
    );
    expect(
      guestPreviewRes.body.breakdown.appliedPromotions[0].promotionId,
    ).toBeUndefined();

    // Customer preview via Pricing (sole financial calculation authority)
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
    expect(
      previewRes.body.breakdown.appliedPromotions[0].promotionId,
    ).toBeUndefined();
    expect(
      previewRes.body.breakdown.appliedPromotions[0].percentageBps,
    ).toBeUndefined();
    expect(previewRes.body.couponOutcomes[0].couponId).toBeUndefined();
    expect(previewRes.body.couponOutcomes[0].promotionId).toBeUndefined();

    // Verify previews did NOT consume coupon or promotion quota!
    const usageCheckRes = await request(app!.getHttpServer())
      .get(
        `/organizations/${s.orgId}/promotions/coupons/${couponRes.body.id}/usage`,
      )
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .expect(200);
    expect(usageCheckRes.body.coupon.reservedCount).toBe(0);
    expect(usageCheckRes.body.coupon.redeemedCount).toBe(0);
    expect(
      await prisma.promotionUsage.count({
        where: { organizationId: s.orgId },
      }),
    ).toBe(0);

    // Public HTTP POST /pricing/quotes rejects MANUAL_QUOTE bypass attempts
    await request(app!.getHttpServer())
      .post('/pricing/quotes')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchId: s.branch1Id,
        purpose: 'MANUAL_QUOTE',
        fulfillmentType: 'DELIVERY',
        items: [{ branchMenuItemId: s.b1PizzaId, quantity: 1 }],
      })
      .expect(400);

    // Issue authoritative quote -> atomically reserves BOTH CouponUsage & PromotionUsage and sets server usageReservationKey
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
    expect(issuedRes.body.usageReservationKey).toBeUndefined();

    const dbQuote = await prisma.priceQuote.findUniqueOrThrow({
      where: { id: quoteId },
      include: { appliedPromotions: true },
    });
    expect(dbQuote.usageReservationKey).toBe(`price-quote:${quoteId}`);

    const reservedCouponUsages = await prisma.couponUsage.findMany({
      where: {
        organizationId: s.orgId,
        reservationKey: `price-quote:${quoteId}`,
      },
    });
    const reservedPromoUsages = await prisma.promotionUsage.findMany({
      where: {
        organizationId: s.orgId,
        reservationKey: `price-quote:${quoteId}`,
      },
    });
    expect(reservedCouponUsages).toHaveLength(1);
    expect(reservedPromoUsages).toHaveLength(2);

    const postIssueCouponUsage = await request(app!.getHttpServer())
      .get(
        `/organizations/${s.orgId}/promotions/coupons/${couponRes.body.id}/usage`,
      )
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .expect(200);
    expect(postIssueCouponUsage.body.coupon.reservedCount).toBe(1);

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
    expect(historicalQuoteRes.body.breakdown.appliedPromotions[0].title).toBe(
      '20% Off All Pizzas',
    );
    expect(
      historicalQuoteRes.body.breakdown.appliedPromotions[0].promotionId,
    ).toBeUndefined();
    expect(
      historicalQuoteRes.body.breakdown.appliedPromotions[0].percentageBps,
    ).toBeUndefined();

    // Verify snapshot internals persisted safely in DB
    const dbPizzaSnap = dbQuote.appliedPromotions.find(
      (p) => p.promotionId === pizzaPromoRes.body.id,
    );
    expect(dbPizzaSnap?.promotionName).toBe('20% Off All Pizzas');
    expect(dbPizzaSnap?.percentageBps).toBe(2000);

    // Also verify Cart reflects automatic promotion seamlessly
    const cartRes = await request(app!.getHttpServer())
      .post('/cart/items')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchMenuItemId: s.b1PizzaId,
        quantity: 1,
      })
      .expect(200);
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
    expect(updatedCartRes.body.pricing.appliedPromotions[0].title).toBe(
      'Renamed Promo',
    );
    expect(
      updatedCartRes.body.pricing.appliedPromotions[0].promotionId,
    ).toBeUndefined();
  });

  it('enforces Idempotency-Key replay/mismatch, Automatic promotion usage limits, independent Promotion vs Coupon limits, and Campaign pause', async () => {
    const s = await setupRestaurantScenario();
    const startsAt = new Date(Date.now() - 3600_000).toISOString();
    const endsAt = new Date(Date.now() + 86_400_000).toISOString();

    const campaignRes = await request(app!.getHttpServer())
      .post(`/organizations/${s.orgId}/promotions/campaigns`)
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .send({
        name: 'Quota Campaign',
        scopeType: 'ALL_ORGANIZATION_BRANCHES',
        startsAt,
        endsAt,
        status: 'ENABLED',
      })
      .expect(201);

    // 1. Automatic promotion capped at 1 application total & 1 per customer
    const limitedAutoRes = await request(app!.getHttpServer())
      .post(`/organizations/${s.orgId}/branches/${s.branch1Id}/promotions`)
      .set('Authorization', `Bearer ${s.branch1MgrToken}`)
      .send({
        name: 'One-Time Auto 30k',
        startsAt,
        endsAt,
        status: 'ENABLED',
        activationMode: 'AUTOMATIC',
        targetType: 'ORDER',
        effectType: 'FIXED_AMOUNT',
        fixedAmountInToman: 30_000,
        applicationBasis: 'ONCE_PER_ORDER',
        maxTotalApplications: 1,
        maxApplicationsPerCustomer: 1,
        priority: 300,
        stackingMode: 'COMBINABLE',
      })
      .expect(201);

    // Checkout 1 with Idempotency-Key -> consumes the single Automatic promotion slot
    const q1Res = await request(app!.getHttpServer())
      .post('/pricing/quotes')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .set('Idempotency-Key', 'e2e-idem-auto-1')
      .send({
        branchId: s.branch1Id,
        purpose: 'ORDER_CHECKOUT',
        fulfillmentType: 'DELIVERY',
        items: [{ branchMenuItemId: s.b1PizzaId, quantity: 1 }],
      })
      .expect(201);
    createdQuoteIds.add(q1Res.body.quoteId as string);
    expect(q1Res.body.breakdown.discountsTotalInToman).toBe(30_000);

    // Retry identical payload + Idempotency-Key -> returns exact same quoteId without extra reservation
    const q1ReplayRes = await request(app!.getHttpServer())
      .post('/pricing/quotes')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .set('Idempotency-Key', 'e2e-idem-auto-1')
      .send({
        branchId: s.branch1Id,
        purpose: 'ORDER_CHECKOUT',
        fulfillmentType: 'DELIVERY',
        items: [{ branchMenuItemId: s.b1PizzaId, quantity: 1 }],
      })
      .expect(201);
    expect(q1ReplayRes.body.quoteId).toBe(q1Res.body.quoteId);
    expect(
      await prisma.promotionUsage.count({
        where: {
          organizationId: s.orgId,
          promotionId: limitedAutoRes.body.id as string,
        },
      }),
    ).toBe(1);
    expect(
      await prisma.couponUsage.count({ where: { organizationId: s.orgId } }),
    ).toBe(0);

    // Reuse same Idempotency-Key with different payload -> 409 Conflict
    await request(app!.getHttpServer())
      .post('/pricing/quotes')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .set('Idempotency-Key', 'e2e-idem-auto-1')
      .send({
        branchId: s.branch1Id,
        purpose: 'ORDER_CHECKOUT',
        fulfillmentType: 'DELIVERY',
        items: [{ branchMenuItemId: s.b1PizzaId, quantity: 2 }],
      })
      .expect(409);

    // Second checkout WITHOUT Idempotency-Key -> automatic limit exhausted so discount drops to 0
    const q2Res = await request(app!.getHttpServer())
      .post('/pricing/quotes')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchId: s.branch1Id,
        purpose: 'ORDER_CHECKOUT',
        fulfillmentType: 'DELIVERY',
        items: [{ branchMenuItemId: s.b1PizzaId, quantity: 1 }],
      })
      .expect(201);
    createdQuoteIds.add(q2Res.body.quoteId as string);
    expect(q2Res.body.breakdown.discountsTotalInToman).toBe(0);

    // 2. Campaign Coupon Promo with maxTotalApplications=1 across TWO coupons CAPA & CAPB (each maxTotalUses=5)
    const campPromoRes = await request(app!.getHttpServer())
      .post(`/organizations/${s.orgId}/promotions`)
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .send({
        campaignId: campaignRes.body.id,
        name: 'Campaign 20k',
        scopeType: 'ALL_ORGANIZATION_BRANCHES',
        startsAt,
        endsAt,
        status: 'ENABLED',
        activationMode: 'COUPON',
        targetType: 'ORDER',
        effectType: 'FIXED_AMOUNT',
        fixedAmountInToman: 20_000,
        applicationBasis: 'ONCE_PER_ORDER',
        maxTotalApplications: 1,
        priority: 100,
        stackingMode: 'COMBINABLE',
      })
      .expect(201);

    await request(app!.getHttpServer())
      .post(`/organizations/${s.orgId}/promotions/coupons`)
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .send({
        promotionId: campPromoRes.body.id,
        code: 'CAPA',
        maxTotalUses: 5,
        status: 'ENABLED',
      })
      .expect(201);

    await request(app!.getHttpServer())
      .post(`/organizations/${s.orgId}/promotions/coupons`)
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .send({
        promotionId: campPromoRes.body.id,
        code: 'CAPB',
        maxTotalUses: 5,
        status: 'ENABLED',
      })
      .expect(201);

    // Pause Campaign -> CAPA is rejected as COUPON_NOT_APPLICABLE (and checkout rejects it)
    await request(app!.getHttpServer())
      .post(
        `/organizations/${s.orgId}/promotions/campaigns/${campaignRes.body.id}/pause`,
      )
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .expect(200);

    const pausedCampVal = await request(app!.getHttpServer())
      .post('/promotions/coupons/validate')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({ branchId: s.branch1Id, code: 'CAPA' })
      .expect(200);
    expect(pausedCampVal.body.isValid).toBe(false);
    expect(pausedCampVal.body.rejectionReason).toBe('COUPON_NOT_APPLICABLE');

    // Re-enable Campaign -> CAPA reserves slot #1; CAPB is rejected by Promotion's independent limit!
    await request(app!.getHttpServer())
      .post(
        `/organizations/${s.orgId}/promotions/campaigns/${campaignRes.body.id}/enable`,
      )
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .expect(200);

    const capARes = await request(app!.getHttpServer())
      .post('/pricing/quotes')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchId: s.branch1Id,
        purpose: 'ORDER_CHECKOUT',
        fulfillmentType: 'DELIVERY',
        couponCodes: ['CAPA'],
        items: [{ branchMenuItemId: s.b1PizzaId, quantity: 1 }],
      })
      .expect(201);
    createdQuoteIds.add(capARes.body.quoteId as string);
    expect(capARes.body.breakdown.discountsTotalInToman).toBe(20_000);

    const capBRejected = await request(app!.getHttpServer())
      .post('/pricing/quotes')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchId: s.branch1Id,
        purpose: 'ORDER_CHECKOUT',
        fulfillmentType: 'DELIVERY',
        couponCodes: ['CAPB'],
        items: [{ branchMenuItemId: s.b1PizzaId, quantity: 1 }],
      })
      .expect(422);
    expect(capBRejected.body.code).toBe('PRICING.COUPON_REJECTED');
  });

  it('recovers capacity on stale reservation expiration, releases reservations on quote save failure, and recovers async compensation failures', async () => {
    const s = await setupRestaurantScenario();
    const startsAt = new Date(Date.now() - 3600_000).toISOString();
    const endsAt = new Date(Date.now() + 86_400_000).toISOString();

    const promoRes = await request(app!.getHttpServer())
      .post(`/organizations/${s.orgId}/promotions`)
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .send({
        name: 'Recovery Test Coupon Promo',
        scopeType: 'ALL_ORGANIZATION_BRANCHES',
        startsAt,
        endsAt,
        status: 'ENABLED',
        activationMode: 'COUPON',
        targetType: 'ORDER',
        effectType: 'FIXED_AMOUNT',
        fixedAmountInToman: 25_000,
        applicationBasis: 'ONCE_PER_ORDER',
        priority: 100,
        stackingMode: 'COMBINABLE',
      })
      .expect(201);

    const couponRes = await request(app!.getHttpServer())
      .post(`/organizations/${s.orgId}/promotions/coupons`)
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .send({
        promotionId: promoRes.body.id,
        code: 'RECOVER1',
        maxTotalUses: 1,
        status: 'ENABLED',
      })
      .expect(201);

    // 1. Synchronous rollback on quoteRepository.save failure -> releases reservation immediately
    const quoteRepo = app!.get(PRICE_QUOTE_REPOSITORY_PORT);
    const saveSpy = vi
      .spyOn(quoteRepo, 'save')
      .mockRejectedValueOnce(new Error('Simulated DB Outage'));

    await request(app!.getHttpServer())
      .post('/pricing/quotes')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchId: s.branch1Id,
        purpose: 'ORDER_CHECKOUT',
        fulfillmentType: 'DELIVERY',
        couponCodes: ['RECOVER1'],
        items: [{ branchMenuItemId: s.b1PizzaId, quantity: 1 }],
      })
      .expect(500);
    saveSpy.mockRestore();

    const afterRollbackCoupon = await prisma.coupon.findUniqueOrThrow({
      where: { id: couponRes.body.id as string },
    });
    expect(afterRollbackCoupon.reservedCount).toBe(0);

    // 2. Both save AND synchronous release fail -> 503 + durable PricingUsageCompensation PENDING -> recovered to RESOLVED
    const promoPort = app!.get(PRICING_PROMOTION_EVALUATION_PORT);
    const saveSpy2 = vi
      .spyOn(quoteRepo, 'save')
      .mockRejectedValueOnce(new Error('DB Outage 2'));
    const releaseSpy = vi
      .spyOn(promoPort, 'releaseUsages')
      .mockRejectedValueOnce(new Error('Release outage'));

    const compFailRes = await request(app!.getHttpServer())
      .post('/pricing/quotes')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchId: s.branch1Id,
        purpose: 'ORDER_CHECKOUT',
        fulfillmentType: 'DELIVERY',
        couponCodes: ['RECOVER1'],
        items: [{ branchMenuItemId: s.b1PizzaId, quantity: 1 }],
      })
      .expect(503);
    saveSpy2.mockRestore();
    releaseSpy.mockRestore();
    expect(compFailRes.body.code).toBe('PRICING.COMPENSATION_FAILED');

    const pendingComps = await prisma.pricingUsageCompensation.findMany({
      where: { organizationId: s.orgId, status: 'PENDING' },
    });
    expect(pendingComps).toHaveLength(1);

    // Make due immediately & run PricingCompensationRecoveryService
    await prisma.pricingUsageCompensation.updateMany({
      where: { id: pendingComps[0].id },
      data: { nextRetryAt: new Date(Date.now() - 1000) },
    });
    const recoveryService = app!.get(PricingCompensationRecoveryService);
    const recoveredCount = await recoveryService.processPendingCompensations();
    expect(recoveredCount).toBeGreaterThanOrEqual(1);

    const resolvedComp = await prisma.pricingUsageCompensation.findUniqueOrThrow(
      { where: { id: pendingComps[0].id } },
    );
    expect(resolvedComp.status).toBe('RESOLVED');
    const postRecoveryCoupon = await prisma.coupon.findUniqueOrThrow({
      where: { id: couponRes.body.id as string },
    });
    expect(postRecoveryCoupon.reservedCount).toBe(0);

    // 3. Stale reservation expiresAt <= now -> worker expires it & restores capacity for checkout
    const issued = await request(app!.getHttpServer())
      .post('/pricing/quotes')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchId: s.branch1Id,
        purpose: 'ORDER_CHECKOUT',
        fulfillmentType: 'DELIVERY',
        couponCodes: ['RECOVER1'],
        items: [{ branchMenuItemId: s.b1PizzaId, quantity: 1 }],
      })
      .expect(201);
    createdQuoteIds.add(issued.body.quoteId as string);

    const pastReserved = new Date(Date.now() - 10_000);
    const pastExpiry = new Date(Date.now() - 5_000);
    await prisma.couponUsage.updateMany({
      where: { organizationId: s.orgId, status: 'RESERVED' },
      data: { reservedAt: pastReserved, expiresAt: pastExpiry },
    });
    await prisma.promotionUsage.updateMany({
      where: { organizationId: s.orgId, status: 'RESERVED' },
      data: { reservedAt: pastReserved, expiresAt: pastExpiry },
    });

    const expirationService = app!.get(PromotionUsageExpirationService);
    const expiredCount = await expirationService.processStaleReservations();
    expect(expiredCount).toBeGreaterThanOrEqual(1);

    const recoveredCheckout = await request(app!.getHttpServer())
      .post('/pricing/quotes')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchId: s.branch1Id,
        purpose: 'ORDER_CHECKOUT',
        fulfillmentType: 'DELIVERY',
        couponCodes: ['RECOVER1'],
        items: [{ branchMenuItemId: s.b1PizzaId, quantity: 1 }],
      })
      .expect(201);
    createdQuoteIds.add(recoveredCheckout.body.quoteId as string);
    expect(recoveredCheckout.body.breakdown.discountsTotalInToman).toBe(25_000);
  });

  it('covers Phase 14 coupon and campaign composition matrix: no discount, coupon-only, campaign-only, combinable stacking, exclusive conflicts, invalid/expired/wrong-branch/ineligible coupons, quantity/item changes, and mid-flight mutation', async () => {
    const s = await setupRestaurantScenario();
    const startsAt = new Date(Date.now() - 3600_000).toISOString();
    const endsAt = new Date(Date.now() + 86_400_000).toISOString();

    // 1. No discounts -> exact subtotal + 9% tax (200,000 + 18,000 = 218,000)
    const noDiscountRes = await request(app!.getHttpServer())
      .post('/pricing/quotes/preview')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchId: s.branch1Id,
        fulfillmentType: 'DELIVERY',
        items: [{ branchMenuItemId: s.b1PizzaId, quantity: 1 }],
      })
      .expect(200);
    expect(noDiscountRes.body.breakdown.itemsSubtotalInToman).toBe(200_000);
    expect(noDiscountRes.body.breakdown.discountsTotalInToman).toBe(0);
    expect(noDiscountRes.body.breakdown.tax.taxAmountInToman).toBe(18_000);
    expect(noDiscountRes.body.breakdown.finalTotalInToman).toBe(218_000);

    // 2 & 3. Create Branch-2-only campaign + promo to verify campaign branch-scope enforcement,
    // and Branch-1 automatic campaign + Branch-1 combinable coupon + EXCLUSIVE coupon.
    const branch2CampRes = await request(app!.getHttpServer())
      .post(`/organizations/${s.orgId}/promotions/campaigns`)
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .send({
        name: 'Karaj Only Campaign',
        scopeType: 'SELECTED_BRANCHES',
        selectedBranchIds: [s.branch2Id],
        startsAt,
        endsAt,
        status: 'ENABLED',
      })
      .expect(201);

    const branch2PromoRes = await request(app!.getHttpServer())
      .post(`/organizations/${s.orgId}/promotions`)
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .send({
        campaignId: branch2CampRes.body.id,
        name: 'Karaj Promo',
        scopeType: 'SELECTED_BRANCHES',
        selectedBranchIds: [s.branch2Id],
        startsAt,
        endsAt,
        status: 'ENABLED',
        activationMode: 'COUPON',
        targetType: 'ORDER',
        effectType: 'FIXED_AMOUNT',
        fixedAmountInToman: 30_000,
        applicationBasis: 'ONCE_PER_ORDER',
        stackingMode: 'COMBINABLE',
      })
      .expect(201);

    await request(app!.getHttpServer())
      .post(`/organizations/${s.orgId}/promotions/coupons`)
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .send({
        promotionId: branch2PromoRes.body.id,
        code: 'KARAJ30',
      })
      .expect(201);

    // Campaign scoped to branch2 must reject coupon evaluation on branch1
    const wrongCampBranchVal = await request(app!.getHttpServer())
      .post('/promotions/coupons/validate')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchId: s.branch1Id,
        code: 'KARAJ30',
        fulfillmentType: 'DELIVERY',
      })
      .expect(200);
    expect(wrongCampBranchVal.body.isValid).toBe(false);
    expect(wrongCampBranchVal.body.rejectionReason).toBe(
      'COUPON_NOT_APPLICABLE',
    );

    // Valid coupon ONLY (requires qty >= 2 Colas, min subtotal 100,000, Pizza-only target)
    const pizzaCouponPromo = await request(app!.getHttpServer())
      .post(`/organizations/${s.orgId}/promotions`)
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .send({
        name: 'Pizza 25k Coupon',
        scopeType: 'ALL_ORGANIZATION_BRANCHES',
        startsAt,
        endsAt,
        status: 'ENABLED',
        activationMode: 'COUPON',
        targetType: 'PRODUCT',
        targetReferences: [
          { referenceType: 'MENU_ITEM', referenceId: s.pizzaItemId },
        ],
        effectType: 'FIXED_AMOUNT',
        fixedAmountInToman: 25_000,
        applicationBasis: 'ONCE_PER_ORDER',
        minOrderSubtotalInToman: 200_000,
        minEligibleQuantity: 2,
        priority: 100,
        stackingMode: 'COMBINABLE',
      })
      .expect(201);

    const pizzaCouponRes = await request(app!.getHttpServer())
      .post(`/organizations/${s.orgId}/promotions/coupons`)
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .send({
        promotionId: pizzaCouponPromo.body.id,
        code: 'PIZZA25K',
      })
      .expect(201);

    // Branch-2-only coupon must be rejected on branch 1
    await request(app!.getHttpServer())
      .post(`/organizations/${s.orgId}/promotions/coupons`)
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .send({
        promotionId: pizzaCouponPromo.body.id,
        code: 'B2ONLY',
        branchId: s.branch2Id,
      })
      .expect(201);

    // Expired coupon (valid at creation, then expires before checkout)
    const oldCouponRes = await request(app!.getHttpServer())
      .post(`/organizations/${s.orgId}/promotions/coupons`)
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .send({
        promotionId: pizzaCouponPromo.body.id,
        code: 'OLDCODE',
        startsAt,
        endsAt,
      })
      .expect(201);
    await prisma.coupon.update({
      where: { id: oldCouponRes.body.id as string },
      data: { endsAt: new Date(Date.now() - 1_000) },
    });

    // Coupon only preview with 2 Pizzas (400,000 - 25,000 = 375,000; tax 33,750 => 408,750)
    const couponOnlyRes = await request(app!.getHttpServer())
      .post('/pricing/quotes/preview')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchId: s.branch1Id,
        fulfillmentType: 'DELIVERY',
        couponCodes: ['pizza25k'],
        items: [{ branchMenuItemId: s.b1PizzaId, quantity: 2 }],
      })
      .expect(200);
    expect(couponOnlyRes.body.breakdown.discountsTotalInToman).toBe(25_000);
    expect(couponOnlyRes.body.breakdown.finalTotalInToman).toBe(408_750);

    // Item change: only Colas (no eligible Pizza items) -> rejected with NO_ELIGIBLE_ITEMS
    const noEligibleItemsRes = await request(app!.getHttpServer())
      .post('/pricing/quotes/preview')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchId: s.branch1Id,
        fulfillmentType: 'DELIVERY',
        couponCodes: ['PIZZA25K'],
        items: [{ branchMenuItemId: s.b1ColaId, quantity: 4 }],
      })
      .expect(200);
    expect(noEligibleItemsRes.body.breakdown.discountsTotalInToman).toBe(0);
    expect(noEligibleItemsRes.body.couponOutcomes[0].applied).toBe(false);
    expect(noEligibleItemsRes.body.couponOutcomes[0].rejectionReason).toBe(
      'NO_ELIGIBLE_ITEMS',
    );

    // Quantity decrease: 1 Pizza -> below minEligibleQuantity (2)
    const minQtyRes = await request(app!.getHttpServer())
      .post('/pricing/quotes/preview')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchId: s.branch1Id,
        fulfillmentType: 'DELIVERY',
        couponCodes: ['PIZZA25K'],
        items: [{ branchMenuItemId: s.b1PizzaId, quantity: 1 }],
      })
      .expect(200);
    expect(minQtyRes.body.breakdown.discountsTotalInToman).toBe(0);
    expect(minQtyRes.body.couponOutcomes[0].rejectionReason).toBe(
      'MINIMUM_QUANTITY_NOT_MET',
    );

    // Invalid, expired, and wrong-branch coupons on eligible 2 Pizzas
    const badCouponsRes = await request(app!.getHttpServer())
      .post('/pricing/quotes/preview')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchId: s.branch1Id,
        fulfillmentType: 'DELIVERY',
        couponCodes: ['NOPE999', 'OLDCODE', 'B2ONLY'],
        items: [{ branchMenuItemId: s.b1PizzaId, quantity: 2 }],
      })
      .expect(200);
    expect(badCouponsRes.body.breakdown.discountsTotalInToman).toBe(0);
    for (const outcome of badCouponsRes.body.couponOutcomes) {
      expect(outcome.applied).toBe(false);
    }

    // Automatic campaign only (10% off order, priority 200) -> stacks later with combinable PIZZA25K (priority 100)
    const autoCampRes = await request(app!.getHttpServer())
      .post(`/organizations/${s.orgId}/promotions/campaigns`)
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .send({
        name: 'Auto Campaign',
        scopeType: 'ALL_ORGANIZATION_BRANCHES',
        startsAt,
        endsAt,
        status: 'ENABLED',
      })
      .expect(201);

    await request(app!.getHttpServer())
      .post(`/organizations/${s.orgId}/promotions`)
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .send({
        campaignId: autoCampRes.body.id,
        name: 'Auto Campaign 10%',
        scopeType: 'ALL_ORGANIZATION_BRANCHES',
        startsAt,
        endsAt,
        status: 'ENABLED',
        activationMode: 'AUTOMATIC',
        targetType: 'ORDER',
        effectType: 'PERCENTAGE',
        percentageBps: 1000,
        priority: 200,
        stackingMode: 'COMBINABLE',
      })
      .expect(201);

    // Auto campaign only on 2 Pizzas: 400,000 - 40,000 = 360,000; tax 32,400 => 392,400
    const autoOnlyRes = await request(app!.getHttpServer())
      .post('/pricing/quotes/preview')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchId: s.branch1Id,
        fulfillmentType: 'DELIVERY',
        items: [{ branchMenuItemId: s.b1PizzaId, quantity: 2 }],
      })
      .expect(200);
    expect(autoOnlyRes.body.breakdown.discountsTotalInToman).toBe(40_000);
    expect(autoOnlyRes.body.breakdown.finalTotalInToman).toBe(392_400);

    // Combinable campaign + combinable coupon: 40,000 (10% auto) + 25,000 (coupon) = 65,000 -> 335,000 + 30,150 tax = 365,150
    const stackedRes = await request(app!.getHttpServer())
      .post('/pricing/quotes/preview')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchId: s.branch1Id,
        fulfillmentType: 'DELIVERY',
        couponCodes: ['PIZZA25K'],
        items: [{ branchMenuItemId: s.b1PizzaId, quantity: 2 }],
      })
      .expect(200);
    expect(stackedRes.body.breakdown.discountsTotalInToman).toBe(65_000);
    expect(stackedRes.body.breakdown.finalTotalInToman).toBe(365_150);

    // EXCLUSIVE promotion (priority 500 -> overrides combinable campaign & coupon; lower priority 50 EXCLUSIVE would be excluded)
    const exclHighPromo = await request(app!.getHttpServer())
      .post(`/organizations/${s.orgId}/promotions`)
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .send({
        name: 'VIP Exclusive 50%',
        scopeType: 'ALL_ORGANIZATION_BRANCHES',
        startsAt,
        endsAt,
        status: 'ENABLED',
        activationMode: 'COUPON',
        targetType: 'ORDER',
        effectType: 'PERCENTAGE',
        percentageBps: 5000,
        priority: 500,
        stackingMode: 'EXCLUSIVE',
      })
      .expect(201);
    await request(app!.getHttpServer())
      .post(`/organizations/${s.orgId}/promotions/coupons`)
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .send({
        promotionId: exclHighPromo.body.id,
        code: 'VIP50',
      })
      .expect(201);

    const exclusiveRes = await request(app!.getHttpServer())
      .post('/pricing/quotes/preview')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchId: s.branch1Id,
        fulfillmentType: 'DELIVERY',
        couponCodes: ['VIP50', 'PIZZA25K'],
        items: [{ branchMenuItemId: s.b1PizzaId, quantity: 2 }],
      })
      .expect(200);
    expect(exclusiveRes.body.breakdown.discountsTotalInToman).toBe(200_000);
    expect(exclusiveRes.body.breakdown.appliedPromotions).toHaveLength(1);
    expect(
      exclusiveRes.body.couponOutcomes.find(
        (c: { normalizedCode: string }) => c.normalizedCode === 'VIP50',
      ).applied,
    ).toBe(true);
    expect(
      exclusiveRes.body.couponOutcomes.find(
        (c: { normalizedCode: string }) => c.normalizedCode === 'PIZZA25K',
      ).applied,
    ).toBe(false);

    // Mid-flight price override between preview and checkout updates issued quote server-authoritatively
    await prisma.branchMenuItem.update({
      where: { id: s.b1PizzaId },
      data: { priceOverride: 250_000n },
    });

    const updatedQuoteRes = await request(app!.getHttpServer())
      .post('/pricing/quotes')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchId: s.branch1Id,
        purpose: 'ORDER_CHECKOUT',
        fulfillmentType: 'DELIVERY',
        couponCodes: ['PIZZA25K'],
        items: [{ branchMenuItemId: s.b1PizzaId, quantity: 2 }],
      })
      .expect(201);
    createdQuoteIds.add(updatedQuoteRes.body.quoteId as string);
    // 2 * 250,000 = 500,000; auto 10% = 50,000; pizza coupon = 25,000 => 425,000 + 38,250 tax = 463,250
    expect(updatedQuoteRes.body.breakdown.itemsSubtotalInToman).toBe(500_000);
    expect(updatedQuoteRes.body.breakdown.discountsTotalInToman).toBe(75_000);
    expect(updatedQuoteRes.body.breakdown.finalTotalInToman).toBe(463_250);
    expect(pizzaCouponRes.body.id).toBeDefined();
  });
});
