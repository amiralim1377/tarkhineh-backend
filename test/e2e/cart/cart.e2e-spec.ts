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

const testBullMqPrefix = `tarkhineh-cart-e2e-${randomUUID()}`;
const testRateLimitKeyPrefix = `tarkhineh-cart-e2e-rl-${randomUUID()}`;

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

function extractCookies(
  setCookieHeader: string | string[] | undefined,
): {
  guestSessionCookie: string;
  guestCsrfCookie: string;
  csrfToken: string;
  rawSetCookies: string[];
} {
  const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : [];
  const guestSession = cookies.find((c) =>
    c.startsWith('cart_guest_session='),
  );
  const guestCsrf = cookies.find((c) => c.startsWith('cart_guest_csrf='));

  if (!guestSession || !guestCsrf) {
    throw new Error('Expected guest session and CSRF cookies to be set.');
  }

  const guestSessionCookie = guestSession.split(';')[0] ?? '';
  const guestCsrfCookie = guestCsrf.split(';')[0] ?? '';
  const csrfToken = guestCsrfCookie.slice('cart_guest_csrf='.length);

  return {
    guestSessionCookie,
    guestCsrfCookie,
    csrfToken,
    rawSetCookies: cookies,
  };
}

describe('Cart Bounded Context (E2E)', () => {
  let app: INestApplication | undefined;
  let prisma: PrismaService;

  const createdUserIds = new Set<string>();
  const createdOrgIds = new Set<string>();
  const createdCartIds = new Set<string>();
  const createdGuestIds = new Set<string>();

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
      if (createdUserIds.size > 0) {
        const customerCarts = await prisma.cart.findMany({
          where: { customerId: { in: [...createdUserIds] } },
          select: { id: true },
        });
        for (const c of customerCarts) {
          createdCartIds.add(c.id);
        }
      }

      if (createdCartIds.size > 0) {
        await prisma.cart.deleteMany({
          where: { id: { in: [...createdCartIds] } },
        });
        createdCartIds.clear();
      }

      if (createdGuestIds.size > 0) {
        await prisma.guestCartSession.deleteMany({
          where: { guestId: { in: [...createdGuestIds] } },
        });
        createdGuestIds.clear();
      }

      // Also clean any guest sessions or carts created during the test
      await prisma.cart.deleteMany({});
      await prisma.guestCartSession.deleteMany({});

      if (createdOrgIds.size > 0) {
        await prisma.organization.deleteMany({
          where: { id: { in: [...createdOrgIds] } },
        });
        createdOrgIds.clear();
      }

      if (createdUserIds.size > 0) {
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

  async function createVerifiedCustomer() {
    const email = `cart-cust-${randomUUID()}@example.com`;
    const password = 'Cart-E2E-Password-123!';
    const passwordHash = await hash(password);

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        displayName: 'Cart Customer',
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
      },
      select: { id: true },
    });

    createdUserIds.add(user.id);

    return { id: user.id, email, password };
  }

  async function loginCustomer(email: string, password: string) {
    const res = await request(app!.getHttpServer())
      .post('/auth/login/email')
      .send({ email, password })
      .expect(200);

    const setCookies = res.headers['set-cookie'];
    const refreshCookie = Array.isArray(setCookies)
      ? (setCookies.find((c: string) => c.startsWith('refresh_token='))?.split(';')[0] ?? '')
      : '';

    return {
      accessToken: res.body.accessToken as string,
      csrfToken: res.body.csrfToken as string,
      refreshCookie,
    };
  }

  async function createMenuFixture() {
    const owner = await createVerifiedCustomer();
    const orgId = randomUUID();
    createdOrgIds.add(orgId);

    await prisma.organization.create({
      data: {
        id: orgId,
        name: 'Tarkhineh',
        slug: `tarkhineh-${orgId.slice(0, 8)}`,
        status: 'ACTIVE',
        ownerUserId: owner.id,
      },
    });

    const vanakBranchId = randomUUID();
    const ekbatanBranchId = randomUUID();

    await prisma.branch.createMany({
      data: [
        {
          id: vanakBranchId,
          organizationId: orgId,
          nameFa: 'شعبه ونک',
          nameEn: 'Vanak',
          slug: `vanak-${vanakBranchId.slice(0, 8)}`,
          status: 'ACTIVE',
          addressFa: 'میدان ونک',
          cityFa: 'تهران',
          countryCode: 'IR',
          timeZoneId: 'Asia/Tehran',
        },
        {
          id: ekbatanBranchId,
          organizationId: orgId,
          nameFa: 'شعبه اکباتان',
          nameEn: 'Ekbatan',
          slug: `ekbatan-${ekbatanBranchId.slice(0, 8)}`,
          status: 'ACTIVE',
          addressFa: 'شهرک اکباتان',
          cityFa: 'تهران',
          countryCode: 'IR',
          timeZoneId: 'Asia/Tehran',
        },
      ],
    });

    const kebabMenuItemId = randomUUID();
    const pizzaMenuItemId = randomUUID();
    const unavailableMenuItemId = randomUUID();

    await prisma.menuItem.createMany({
      data: [
        {
          id: kebabMenuItemId,
          organizationId: orgId,
          nameFa: 'چلو کباب کوبیده',
          nameEn: 'Koobideh Kebab',
          basePrice: 300_000n,
          status: 'ACTIVE',
        },
        {
          id: pizzaMenuItemId,
          organizationId: orgId,
          nameFa: 'پیتزا مخصوص',
          nameEn: 'Special Pizza',
          basePrice: 400_000n,
          status: 'ACTIVE',
        },
        {
          id: unavailableMenuItemId,
          organizationId: orgId,
          nameFa: 'خوراک ویژه',
          nameEn: 'Special Dish',
          basePrice: 250_000n,
          status: 'ACTIVE',
        },
      ],
    });

    const vanakKebabId = randomUUID();
    const vanakPizzaId = randomUUID();
    const vanakUnavailableId = randomUUID();
    const ekbatanKebabId = randomUUID();

    await prisma.branchMenuItem.createMany({
      data: [
        {
          id: vanakKebabId,
          organizationId: orgId,
          branchId: vanakBranchId,
          menuItemId: kebabMenuItemId,
          priceOverride: null,
          status: 'ACTIVE',
          availability: 'AVAILABLE',
        },
        {
          id: vanakPizzaId,
          organizationId: orgId,
          branchId: vanakBranchId,
          menuItemId: pizzaMenuItemId,
          priceOverride: 450_000n,
          status: 'ACTIVE',
          availability: 'AVAILABLE',
        },
        {
          id: vanakUnavailableId,
          organizationId: orgId,
          branchId: vanakBranchId,
          menuItemId: unavailableMenuItemId,
          priceOverride: null,
          status: 'ACTIVE',
          availability: 'UNAVAILABLE',
        },
        {
          id: ekbatanKebabId,
          organizationId: orgId,
          branchId: ekbatanBranchId,
          menuItemId: kebabMenuItemId,
          priceOverride: 320_000n,
          status: 'ACTIVE',
          availability: 'AVAILABLE',
        },
      ],
    });

    return {
      orgId,
      vanakBranchId,
      ekbatanBranchId,
      vanakKebabId,
      vanakPizzaId,
      vanakUnavailableId,
      ekbatanKebabId,
    };
  }

  it('supports guest cart creation, refresh retrieval, CSRF enforcement, single-branch rule, and item removal', async () => {
    const menu = await createMenuFixture();

    // 1. Fresh guest GET /cart returns empty cart without setting a DB session
    const initialGet = await request(app!.getHttpServer())
      .get('/cart')
      .expect(200);
    expect(initialGet.body).toMatchObject({
      id: null,
      ownerType: 'GUEST',
      branchId: null,
      items: [],
      subtotalInToman: 0,
    });

    // 2. Guest adds first item -> sets HttpOnly session cookie and CSRF token
    const addRes = await request(app!.getHttpServer())
      .post('/cart/items')
      .send({ branchMenuItemId: menu.vanakKebabId, quantity: 2 })
      .expect(200);

    const { guestSessionCookie, csrfToken, rawSetCookies } = extractCookies(
      addRes.headers['set-cookie'],
    );
    const sessionHeader = rawSetCookies.find((c) =>
      c.startsWith('cart_guest_session='),
    );
    expect(sessionHeader).toContain('HttpOnly');
    expect(sessionHeader).toContain('SameSite=Lax');
    expect(sessionHeader).toContain('Path=/cart');

    expect(addRes.body).toMatchObject({
      id: expect.any(String),
      ownerType: 'GUEST',
      branchId: menu.vanakBranchId,
      itemCount: 1,
      totalQuantity: 2,
      subtotalInToman: 600_000,
    });
    expect(addRes.body).not.toHaveProperty('guestId');
    expect(addRes.body).not.toHaveProperty('rawSessionToken');

    const cartItemId = addRes.body.items[0].id as string;

    // 3. Guest refreshes page and retrieves the same cart via HttpOnly cookie
    const refreshGet = await request(app!.getHttpServer())
      .get('/cart')
      .set('Cookie', guestSessionCookie)
      .expect(200);
    expect(refreshGet.body.id).toBe(addRes.body.id);
    expect(refreshGet.body.subtotalInToman).toBe(600_000);

    // 4. Guest write without CSRF token is rejected (403) without modifying cart
    const missingCsrfRes = await request(app!.getHttpServer())
      .patch(`/cart/items/${cartItemId}/quantity`)
      .set('Cookie', guestSessionCookie)
      .send({ quantity: 5 })
      .expect(403);
    expect(missingCsrfRes.body.code).toBe('CART.GUEST_SESSION_CSRF_INVALID');

    // 5. Guest write with valid CSRF succeeds
    const updateRes = await request(app!.getHttpServer())
      .patch(`/cart/items/${cartItemId}/quantity`)
      .set('Cookie', guestSessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ quantity: 3 })
      .expect(200);
    expect(updateRes.body.subtotalInToman).toBe(900_000);

    // 6. Single-branch invariant: adding item from Ekbatan fails with 409
    const branchMismatchRes = await request(app!.getHttpServer())
      .post('/cart/items')
      .set('Cookie', guestSessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ branchMenuItemId: menu.ekbatanKebabId, quantity: 1 })
      .expect(409);
    expect(branchMismatchRes.body.code).toBe('CART.BRANCH_MISMATCH');

    // 7. Removing the final item clears branchId so guest can shop from Ekbatan
    const removeRes = await request(app!.getHttpServer())
      .delete(`/cart/items/${cartItemId}`)
      .set('Cookie', guestSessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .expect(200);
    expect(removeRes.body.branchId).toBeNull();
    expect(removeRes.body.items).toEqual([]);

    const ekbatanAddRes = await request(app!.getHttpServer())
      .post('/cart/items')
      .set('Cookie', guestSessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ branchMenuItemId: menu.ekbatanKebabId, quantity: 1 })
      .expect(200);
    expect(ekbatanAddRes.body.branchId).toBe(menu.ekbatanBranchId);
    expect(ekbatanAddRes.body.subtotalInToman).toBe(320_000);
  });

  it('rejects invalid/unavailable menu offerings and preserves items that later become unavailable', async () => {
    const menu = await createMenuFixture();

    // Unavailable item cannot be added
    const unavailRes = await request(app!.getHttpServer())
      .post('/cart/items')
      .send({ branchMenuItemId: menu.vanakUnavailableId, quantity: 1 })
      .expect(422);
    expect(unavailRes.body.code).toBe('CART.MENU_ITEM_NOT_AVAILABLE');

    // Non-existent item returns 404
    const notFoundRes = await request(app!.getHttpServer())
      .post('/cart/items')
      .send({ branchMenuItemId: randomUUID(), quantity: 1 })
      .expect(404);
    expect(notFoundRes.body.code).toBe('CART.MENU_ITEM_NOT_FOUND');

    // Client-supplied extra field (e.g. price) is rejected
    await request(app!.getHttpServer())
      .post('/cart/items')
      .send({
        branchMenuItemId: menu.vanakKebabId,
        quantity: 1,
        priceInToman: 1,
      })
      .expect(400);

    // Add available item, then mark it UNAVAILABLE in Menu
    const addRes = await request(app!.getHttpServer())
      .post('/cart/items')
      .send({ branchMenuItemId: menu.vanakPizzaId, quantity: 2 })
      .expect(200);
    const { guestSessionCookie } = extractCookies(addRes.headers['set-cookie']);

    await prisma.branchMenuItem.update({
      where: { id: menu.vanakPizzaId },
      data: { availability: 'UNAVAILABLE' },
    });

    const getRes = await request(app!.getHttpServer())
      .get('/cart')
      .set('Cookie', guestSessionCookie)
      .expect(200);

    expect(getRes.body.itemCount).toBe(1);
    expect(getRes.body.hasUnavailableItems).toBe(true);
    expect(getRes.body.unavailableItemsCount).toBe(1);
    expect(getRes.body.subtotalInToman).toBe(0);
    expect(getRes.body.items[0]).toMatchObject({
      branchMenuItemId: menu.vanakPizzaId,
      isOrderable: false,
      unavailableReason: 'ITEM_UNAVAILABLE',
    });
  });

  it('supports Scenario A & D: guest claims cart on login, survives logout and another session', async () => {
    const menu = await createMenuFixture();
    const customer = await createVerifiedCustomer();

    // Guest creates cart
    const addRes = await request(app!.getHttpServer())
      .post('/cart/items')
      .send({ branchMenuItemId: menu.vanakKebabId, quantity: 2 })
      .expect(200);
    const { guestSessionCookie } = extractCookies(addRes.headers['set-cookie']);
    const guestCartId = addRes.body.id as string;

    // Customer logs in and claims guest cart
    const session1 = await loginCustomer(customer.email, customer.password);

    const claimRes = await request(app!.getHttpServer())
      .post('/cart/claim')
      .set('Authorization', `Bearer ${session1.accessToken}`)
      .set('Cookie', guestSessionCookie)
      .expect(200);

    expect(claimRes.body.outcome).toBe('CLAIMED');
    expect(claimRes.body.cart.id).toBe(guestCartId);
    expect(claimRes.body.cart.ownerType).toBe('CUSTOMER');
    expect(claimRes.body.cart.subtotalInToman).toBe(600_000);

    // Old guest session cookie is revoked and can no longer access cart
    const revokedRes = await request(app!.getHttpServer())
      .get('/cart')
      .set('Cookie', guestSessionCookie)
      .expect(401);
    expect(revokedRes.body.code).toBe('CART.GUEST_SESSION_INVALID');

    // Customer logs out -> customer cart must remain intact
    await request(app!.getHttpServer())
      .post('/auth/logout')
      .set('Cookie', session1.refreshCookie)
      .set('X-CSRF-Token', session1.csrfToken)
      .expect(200);

    // Customer logs in from another device/session and retrieves the same cart
    const session2 = await loginCustomer(customer.email, customer.password);
    const secondDeviceCart = await request(app!.getHttpServer())
      .get('/cart')
      .set('Authorization', `Bearer ${session2.accessToken}`)
      .expect(200);

    expect(secondDeviceCart.body.id).toBe(guestCartId);
    expect(secondDeviceCart.body.totalQuantity).toBe(2);

    // Invalid Bearer token must fail closed with 401 (never fall back to guest)
    await request(app!.getHttpServer())
      .get('/cart')
      .set('Authorization', 'Bearer invalid.jwt.token')
      .expect(401);
  });

  it('supports Scenario B (same-branch merge) and Scenario C (different-branch explicit replace)', async () => {
    const menu = await createMenuFixture();
    const customer = await createVerifiedCustomer();
    const auth = await loginCustomer(customer.email, customer.password);

    // Customer builds cart at Vanak (2x Kebab)
    const customerCartRes = await request(app!.getHttpServer())
      .post('/cart/items')
      .set('Authorization', `Bearer ${auth.accessToken}`)
      .send({ branchMenuItemId: menu.vanakKebabId, quantity: 2 })
      .expect(200);
    const customerCartId = customerCartRes.body.id as string;

    // Guest builds cart at Vanak (3x Kebab + 1x Pizza)
    const g1 = await request(app!.getHttpServer())
      .post('/cart/items')
      .send({ branchMenuItemId: menu.vanakKebabId, quantity: 3 })
      .expect(200);
    const g1Cookies = extractCookies(g1.headers['set-cookie']);

    await request(app!.getHttpServer())
      .post('/cart/items')
      .set('Cookie', g1Cookies.guestSessionCookie)
      .set('X-CSRF-Token', g1Cookies.csrfToken)
      .send({ branchMenuItemId: menu.vanakPizzaId, quantity: 1 })
      .expect(200);

    // Scenario B: claim merges same-branch guest cart into customer cart
    const mergeRes = await request(app!.getHttpServer())
      .post('/cart/claim')
      .set('Authorization', `Bearer ${auth.accessToken}`)
      .set('Cookie', g1Cookies.guestSessionCookie)
      .expect(200);

    expect(mergeRes.body.outcome).toBe('MERGED');
    expect(mergeRes.body.cart.id).toBe(customerCartId);
    expect(mergeRes.body.cart.itemCount).toBe(2);
    expect(mergeRes.body.cart.totalQuantity).toBe(6);
    expect(mergeRes.body.cart.subtotalInToman).toBe(5 * 300_000 + 450_000);

    const mergedGuestCartRecord = await prisma.cart.findUnique({
      where: { id: g1.body.id as string },
    });
    expect(mergedGuestCartRecord?.status).toBe('MERGED');
    expect(mergedGuestCartRecord?.mergedIntoCartId).toBe(customerCartId);

    // Scenario C: new guest builds cart at Ekbatan
    const g2 = await request(app!.getHttpServer())
      .post('/cart/items')
      .send({ branchMenuItemId: menu.ekbatanKebabId, quantity: 1 })
      .expect(200);
    const g2Cookies = extractCookies(g2.headers['set-cookie']);
    const ekbatanGuestCartId = g2.body.id as string;

    const conflictRes = await request(app!.getHttpServer())
      .post('/cart/claim')
      .set('Authorization', `Bearer ${auth.accessToken}`)
      .set('Cookie', g2Cookies.guestSessionCookie)
      .expect(409);

    expect(conflictRes.body.code).toBe(
      'CART.BRANCH_CONFLICT_RESOLUTION_REQUIRED',
    );
    expect(conflictRes.body.params).toMatchObject({
      customerBranchId: menu.vanakBranchId,
      guestBranchId: menu.ekbatanBranchId,
    });

    // Customer explicitly chooses USE_GUEST
    const replaceRes = await request(app!.getHttpServer())
      .post('/cart/replace')
      .set('Authorization', `Bearer ${auth.accessToken}`)
      .set('Cookie', g2Cookies.guestSessionCookie)
      .send({ strategy: 'USE_GUEST' })
      .expect(200);

    expect(replaceRes.body.outcome).toBe('REPLACED_WITH_GUEST');
    expect(replaceRes.body.cart.id).toBe(ekbatanGuestCartId);
    expect(replaceRes.body.cart.branchId).toBe(menu.ekbatanBranchId);

    const replacedCustomerCart = await prisma.cart.findUnique({
      where: { id: customerCartId },
    });
    expect(replacedCustomerCart?.status).toBe('REPLACED');
    expect(replacedCustomerCart?.replacedByCartId).toBe(ekbatanGuestCartId);
  });

  it('supports DELETE /cart/items, explicit POST /cart/merge, KEEP_CUSTOMER replace, and Cookie JWT auth', async () => {
    const menu = await createMenuFixture();
    const customer = await createVerifiedCustomer();
    const auth = await loginCustomer(customer.email, customer.password);

    // Cookie JWT auth works on /cart
    const cookieAdd = await request(app!.getHttpServer())
      .post('/cart/items')
      .set('Cookie', `access_token=${auth.accessToken}`)
      .send({ branchMenuItemId: menu.vanakKebabId, quantity: 1 })
      .expect(200);
    expect(cookieAdd.body.ownerType).toBe('CUSTOMER');
    const customerCartId = cookieAdd.body.id as string;

    // Guest creates different-branch cart at Ekbatan
    const guestEkbatan = await request(app!.getHttpServer())
      .post('/cart/items')
      .send({ branchMenuItemId: menu.ekbatanKebabId, quantity: 1 })
      .expect(200);
    const ekbatanCookies = extractCookies(guestEkbatan.headers['set-cookie']);

    // KEEP_CUSTOMER keeps customer cart and marks guest cart REPLACED
    const keepRes = await request(app!.getHttpServer())
      .post('/cart/replace')
      .set('Authorization', `Bearer ${auth.accessToken}`)
      .set('Cookie', ekbatanCookies.guestSessionCookie)
      .send({ strategy: 'KEEP_CUSTOMER' })
      .expect(200);
    expect(keepRes.body.outcome).toBe('KEPT_CUSTOMER');
    expect(keepRes.body.cart.id).toBe(customerCartId);

    const replacedGuestCart = await prisma.cart.findUnique({
      where: { id: guestEkbatan.body.id as string },
    });
    expect(replacedGuestCart?.status).toBe('REPLACED');
    expect(replacedGuestCart?.replacedByCartId).toBe(customerCartId);

    // New guest creates same-branch cart at Vanak -> explicit POST /cart/merge
    const guestVanak = await request(app!.getHttpServer())
      .post('/cart/items')
      .send({ branchMenuItemId: menu.vanakPizzaId, quantity: 2 })
      .expect(200);
    const vanakCookies = extractCookies(guestVanak.headers['set-cookie']);

    const mergeRes = await request(app!.getHttpServer())
      .post('/cart/merge')
      .set('Authorization', `Bearer ${auth.accessToken}`)
      .set('Cookie', vanakCookies.guestSessionCookie)
      .expect(200);
    expect(mergeRes.body.outcome).toBe('MERGED');
    expect(mergeRes.body.cart.itemCount).toBe(2);

    // DELETE /cart/items clears all items and resets branchId
    const clearRes = await request(app!.getHttpServer())
      .delete('/cart/items')
      .set('Authorization', `Bearer ${auth.accessToken}`)
      .expect(200);
    expect(clearRes.body.branchId).toBeNull();
    expect(clearRes.body.items).toEqual([]);
  });
});
