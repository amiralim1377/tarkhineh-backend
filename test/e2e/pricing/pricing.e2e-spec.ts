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
import { appCreate } from '../../../src/app.create.js';
import { OUTBOUND_EMAIL_PROVIDER } from '../../../src/contexts/outbound-email/application/ports/outbound-email-provider.port.js';
import { PrismaService } from '../../../src/prisma/prisma.service.js';

const originalDatabaseUrl = process.env.DATABASE_URL;
const originalBullMqPrefix = process.env.BULLMQ_PREFIX;
const originalRateLimitKeyPrefix = process.env.RATE_LIMIT_KEY_PREFIX;

const testBullMqPrefix = `tarkhineh-pricing-e2e-${randomUUID()}`;
const testRateLimitKeyPrefix = `tarkhineh-pricing-e2e-rl-${randomUUID()}`;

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
    await redis.ping();

    let cursor = '0';
    const pattern = `${prefix}:*`;

    do {
      const [nextCursor, keys] = await redis.scan(
        cursor,
        'MATCH',
        pattern,
        'COUNT',
        100,
      );

      for (let index = 0; index < keys.length; index += 100) {
        const batch = keys.slice(index, index + 100);
        if (batch.length > 0) {
          await redis.unlink(...batch);
        }
      }

      cursor = nextCursor;
    } while (cursor !== '0');
  } finally {
    if (redis.status === 'ready') {
      try {
        await redis.quit();
      } catch {
        redis.disconnect();
      }
    } else {
      redis.disconnect();
    }
  }
}

describe('Pricing Bounded Context (E2E)', () => {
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
        await prisma.roleAssignment.deleteMany({
          where: {
            OR: [
              { organizationMembership: { organizationId: { in: orgIds } } },
              { branchMembership: { organizationId: { in: orgIds } } },
            ],
          },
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
    const email = `pricing-user-${randomUUID()}@example.com`;
    const password = 'Pricing-E2E-Password-123!';
    const passwordHash = await hash(password);

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        displayName: 'Pricing User',
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
      },
      select: { id: true },
    });

    createdUserIds.add(user.id);
    return { id: user.id, email, password };
  }

  async function loginUser(email: string, password: string) {
    const res = await request(app!.getHttpServer())
      .post('/auth/login/email')
      .send({ email, password })
      .expect(200);

    return res.body.accessToken as string;
  }

  async function createMenuScenario() {
    const owner = await createVerifiedUser();
    const customer = await createVerifiedUser();

    const ownerToken = await loginUser(owner.email, owner.password);
    const customerToken = await loginUser(customer.email, customer.password);

    // Create organization via HTTP so Access Control assigns ORGANIZATION_OWNER role
    const orgRes = await request(app!.getHttpServer())
      .post('/organizations')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Tarkhineh Pricing Org',
        slug: `pricing-org-${randomUUID().slice(0, 8)}`,
      })
      .expect(201);

    const orgId = orgRes.body.organizationId as string;
    createdOrgIds.add(orgId);

    const branchId = randomUUID();
    await prisma.branch.create({
      data: {
        id: branchId,
        organizationId: orgId,
        nameFa: 'شعبه سعادت‌آباد',
        nameEn: 'Saadat Abad',
        slug: `saadat-${branchId.slice(0, 8)}`,
        status: 'ACTIVE',
        addressFa: 'سعادت‌آباد',
        cityFa: 'تهران',
        countryCode: 'IR',
        timeZoneId: 'Asia/Tehran',
      },
    });

    const kebabItemId = randomUUID();
    const saladItemId = randomUUID();
    await prisma.menuItem.createMany({
      data: [
        {
          id: kebabItemId,
          organizationId: orgId,
          nameFa: 'کباب برگ',
          basePrice: 500_000n,
          status: 'ACTIVE',
        },
        {
          id: saladItemId,
          organizationId: orgId,
          nameFa: 'سالاد فصل',
          basePrice: 120_000n,
          status: 'ACTIVE',
        },
      ],
    });

    const kebabBmiId = randomUUID();
    const saladBmiId = randomUUID();
    await prisma.branchMenuItem.createMany({
      data: [
        {
          id: kebabBmiId,
          organizationId: orgId,
          branchId,
          menuItemId: kebabItemId,
          priceOverride: 550_000n,
          status: 'ACTIVE',
          availability: 'AVAILABLE',
        },
        {
          id: saladBmiId,
          organizationId: orgId,
          branchId,
          menuItemId: saladItemId,
          priceOverride: null,
          status: 'ACTIVE',
          availability: 'AVAILABLE',
        },
      ],
    });

    return {
      owner,
      customer,
      ownerToken,
      customerToken,
      orgId,
      branchId,
      kebabBmiId,
      saladBmiId,
    };
  }

  it('configures branch pricing policy, reflects tax & charges in Cart, and issues & recalculates Price Quotes', async () => {
    const s = await createMenuScenario();

    // 1. Customer cannot read or modify branch pricing policy (403)
    await request(app!.getHttpServer())
      .get(
        `/organizations/${s.orgId}/branches/${s.branchId}/pricing-policy`,
      )
      .set('Authorization', `Bearer ${s.customerToken}`)
      .expect(403);

    // 2. Owner reads unconfigured baseline policy
    const baselineRes = await request(app!.getHttpServer())
      .get(
        `/organizations/${s.orgId}/branches/${s.branchId}/pricing-policy`,
      )
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .expect(200);

    expect(baselineRes.body).toMatchObject({
      id: null,
      isConfigured: false,
      taxRateBps: 0,
      chargeRules: [],
    });

    // 3. Owner configures 9% tax + packaging fee (ALWAYS) + delivery fee (DELIVERY_ONLY)
    const upsertRes = await request(app!.getHttpServer())
      .put(
        `/organizations/${s.orgId}/branches/${s.branchId}/pricing-policy`,
      )
      .set('Authorization', `Bearer ${s.ownerToken}`)
      .send({
        taxRateBps: 900,
        taxCalculationBasis: 'ITEMS_SUBTOTAL',
        roundingMode: 'HALF_UP',
        chargeRules: [
          {
            code: 'PACKAGING',
            type: 'PACKAGING',
            label: 'بسته‌بندی',
            amountInToman: 20_000,
            applicability: 'ALWAYS',
            taxable: false,
            isEnabled: true,
          },
          {
            code: 'DELIVERY',
            type: 'DELIVERY',
            label: 'ارسال',
            amountInToman: 40_000,
            applicability: 'DELIVERY_ONLY',
            taxable: false,
            isEnabled: true,
          },
        ],
      })
      .expect(200);

    createdPolicyIds.add(upsertRes.body.id as string);
    expect(upsertRes.body.isConfigured).toBe(true);
    expect(upsertRes.body.taxRateBps).toBe(900);

    // 4. Cart consumes Pricing automatically (UNSPECIFIED fulfillment -> PACKAGING applies, DELIVERY_ONLY does not)
    const cartRes = await request(app!.getHttpServer())
      .post('/cart/items')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({ branchMenuItemId: s.kebabBmiId, quantity: 2 })
      .expect(200);

    // 2 * 550,000 = 1,100,000 subtotal; packaging = 20,000; tax = 9% of 1,100,000 = 99,000; total = 1,219,000
    expect(cartRes.body.subtotalInToman).toBe(1_100_000);
    expect(cartRes.body.pricing).toMatchObject({
      currency: 'TOMAN',
      subtotalInToman: 1_100_000,
      chargesTotalInToman: 20_000,
      taxInToman: 99_000,
      totalInToman: 1_219_000,
    });

    // 5. Preview price quote for DELIVERY fulfillment includes both PACKAGING + DELIVERY
    const previewRes = await request(app!.getHttpServer())
      .post('/pricing/quotes/preview')
      .send({
        branchId: s.branchId,
        fulfillmentType: 'DELIVERY',
        items: [
          { branchMenuItemId: s.kebabBmiId, quantity: 1 },
          { branchMenuItemId: s.saladBmiId, quantity: 2 },
        ],
      })
      .expect(200);

    // 1*550,000 + 2*120,000 = 790,000; charges = 20,000 + 40,000 = 60,000; tax = 9% * 790,000 = 71,100; total = 921,100
    expect(previewRes.body.breakdown.itemsSubtotalInToman).toBe(790_000);
    expect(previewRes.body.breakdown.chargesTotalInToman).toBe(60_000);
    expect(previewRes.body.breakdown.tax.taxAmountInToman).toBe(71_100);
    expect(previewRes.body.breakdown.finalTotalInToman).toBe(921_100);

    // 6. Customer issues immutable quote snapshot
    const issueRes = await request(app!.getHttpServer())
      .post('/pricing/quotes')
      .set('Authorization', `Bearer ${s.customerToken}`)
      .send({
        branchId: s.branchId,
        purpose: 'ORDER_CHECKOUT',
        fulfillmentType: 'DELIVERY',
        items: [{ branchMenuItemId: s.kebabBmiId, quantity: 1 }],
      })
      .expect(201);

    const quoteId = issueRes.body.quoteId as string;
    createdQuoteIds.add(quoteId);
    expect(issueRes.body.status).toBe('ISSUED');
    expect(issueRes.body.breakdown.finalTotalInToman).toBe(659_500);

    // 7. Customer can inspect their issued quote; Menu price change later does NOT mutate the issued quote!
    await prisma.branchMenuItem.update({
      where: { id: s.kebabBmiId },
      data: { priceOverride: 700_000n },
    });

    const fetchedQuoteRes = await request(app!.getHttpServer())
      .get(`/pricing/quotes/${quoteId}`)
      .set('Authorization', `Bearer ${s.customerToken}`)
      .expect(200);

    expect(fetchedQuoteRes.body.breakdown.finalTotalInToman).toBe(659_500);

    // Fresh preview reflects the updated Menu price (700,000 + 60,000 + 63,000 = 823,000)
    const freshPreviewRes = await request(app!.getHttpServer())
      .post('/pricing/quotes/preview')
      .send({
        branchId: s.branchId,
        fulfillmentType: 'DELIVERY',
        items: [{ branchMenuItemId: s.kebabBmiId, quantity: 1 }],
      })
      .expect(200);

    expect(freshPreviewRes.body.breakdown.finalTotalInToman).toBe(823_000);
  });
});
