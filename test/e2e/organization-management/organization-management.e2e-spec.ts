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
import { CryptoSecureTokenFactory } from '../../../src/shared/infrastructure/security/crypto-secure-token.factory.js';

const originalDatabaseUrl = process.env.DATABASE_URL;
const originalBullMqPrefix = process.env.BULLMQ_PREFIX;
const originalRateLimitKeyPrefix = process.env.RATE_LIMIT_KEY_PREFIX;

const testBullMqPrefix = `tarkhineh-org-e2e-${randomUUID()}`;
const testRateLimitKeyPrefix = `tarkhineh-org-e2e-rl-${randomUUID()}`;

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

describe('Organization Management Bounded Context (E2E)', () => {
  let app: INestApplication | undefined;
  let prisma: PrismaService;

  const createdUserIds = new Set<string>();
  const createdOrgIds = new Set<string>();

  const outboundEmailProviderMock = {
    send: vi.fn().mockResolvedValue({
      providerMessageId: 'e2e-org-provider-message-id',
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
    vi.restoreAllMocks();
    outboundEmailProviderMock.send.mockResolvedValue({
      providerMessageId: 'e2e-org-provider-message-id',
    });

    try {
      if (createdOrgIds.size > 0) {
        const orgIds = [...createdOrgIds];

        const invitations = await prisma.membershipInvitation.findMany({
          where: { organizationId: { in: orgIds } },
          select: { id: true },
        });
        const invitationIds = invitations.map((inv) => inv.id);

        if (invitationIds.length > 0) {
          await prisma.outboundEmailMessage.deleteMany({
            where: {
              aggregateId: { in: invitationIds },
            },
          });
        }

        await prisma.roleAssignment.deleteMany({
          where: {
            OR: [
              { organizationMembership: { organizationId: { in: orgIds } } },
              { branchMembership: { organizationId: { in: orgIds } } },
            ],
          },
        });
        await prisma.branchWorkingPeriod.deleteMany({
          where: {
            workingDay: {
              branch: { organizationId: { in: orgIds } },
            },
          },
        });
        await prisma.branchWorkingDay.deleteMany({
          where: {
            branch: { organizationId: { in: orgIds } },
          },
        });
        await prisma.branchMembership.deleteMany({
          where: { organizationId: { in: orgIds } },
        });
        await prisma.membershipInvitation.deleteMany({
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

  async function createAndLoginVerifiedUser(displayName: string) {
    const email = `org-e2e-${randomUUID()}@example.com`;
    const password = 'Org-E2E-Password-123!';
    const passwordHash = await hash(password);

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        displayName,
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
      },
      select: { id: true },
    });

    createdUserIds.add(user.id);

    const loginRes = await request(app!.getHttpServer())
      .post('/auth/login/email')
      .send({ email, password })
      .expect(200);

    return {
      id: user.id,
      email,
      accessToken: loginRes.body.accessToken as string,
    };
  }

  it('rejects unauthenticated access to organization endpoints', async () => {
    await request(app!.getHttpServer()).get('/organizations').expect(401);
  });

  it('executes full organization, branch, working hours, invitation, member lifecycle, and ownership transfer workflow', async () => {
    const owner = await createAndLoginVerifiedUser('Original Owner');
    const teammate = await createAndLoginVerifiedUser('Teammate User');
    const outsider = await createAndLoginVerifiedUser('Outsider User');

    const tokenCreateSpy = vi.spyOn(
      CryptoSecureTokenFactory.prototype,
      'create',
    );

    const server = app!.getHttpServer();
    const orgSlug = `tarkhineh-e2e-${randomUUID().slice(0, 8)}`;

    // 1. Create Organization
    const createOrgRes = await request(server)
      .post('/organizations')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ name: 'Tarkhineh Restaurant Group', slug: orgSlug })
      .expect(201);

    const organizationId = createOrgRes.body.organizationId as string;
    expect(organizationId).toEqual(expect.any(String));
    createdOrgIds.add(organizationId);

    // Duplicate slug -> 409 Conflict
    await request(server)
      .post('/organizations')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ name: 'Duplicate Org', slug: orgSlug })
      .expect(409);

    // 2. List & Read & Rename Organization
    const listOrgsRes = await request(server)
      .get('/organizations')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .expect(200);
    expect(
      listOrgsRes.body.items.some(
        (org: { id: string }) => org.id === organizationId,
      ),
    ).toBe(true);

    await request(server)
      .patch(`/organizations/${organizationId}`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ name: 'Tarkhineh Flagship' })
      .expect(200);

    // Outsider cannot read organization
    await request(server)
      .get(`/organizations/${organizationId}`)
      .set('Authorization', `Bearer ${outsider.accessToken}`)
      .expect(403);

    // 3. Suspend & Reactivate Organization
    await request(server)
      .patch(`/organizations/${organizationId}/suspend`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .expect(200);

    // Mutations rejected while suspended
    await request(server)
      .patch(`/organizations/${organizationId}`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ name: 'Should Fail' })
      .expect(409);

    // Owner can still read suspended organization, outsider cannot activate it
    const suspendedGet = await request(server)
      .get(`/organizations/${organizationId}`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .expect(200);
    expect(suspendedGet.body.status).toBe('SUSPENDED');

    await request(server)
      .patch(`/organizations/${organizationId}/activate`)
      .set('Authorization', `Bearer ${outsider.accessToken}`)
      .expect(403);

    await request(server)
      .patch(`/organizations/${organizationId}/activate`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .expect(200);

    // 4. Create, Update, Status Toggle, and Working Hours on Branch
    const createBranchRes = await request(server)
      .post(`/organizations/${organizationId}/branches`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({
        nameFa: 'شعبه ونک',
        nameEn: 'Vanak Branch',
        slug: 'vanak',
        phoneNumber: '+982188888888',
        addressFa: 'تهران، میدان ونک',
        cityFa: 'تهران',
        countryCode: 'IR',
        timeZoneId: 'Asia/Tehran',
      })
      .expect(201);

    const branchId = createBranchRes.body.branchId as string;

    await request(server)
      .patch(`/organizations/${organizationId}/branches/${branchId}`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ nameEn: 'Vanak Central' })
      .expect(200);

    await request(server)
      .patch(
        `/organizations/${organizationId}/branches/${branchId}/deactivate`,
      )
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .expect(200);

    await request(server)
      .patch(`/organizations/${organizationId}/branches/${branchId}/activate`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .expect(200);

    // Invalid overlapping working hours -> 422
    await request(server)
      .put(
        `/organizations/${organizationId}/branches/${branchId}/working-hours`,
      )
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({
        days: [
          {
            dayOfWeek: 'SATURDAY',
            isClosed: false,
            periods: [
              { startMinute: 540, endMinute: 720, endsNextDay: false },
              { startMinute: 660, endMinute: 900, endsNextDay: false },
            ],
          },
        ],
      })
      .expect(422);

    // Valid working hours schedule
    await request(server)
      .put(
        `/organizations/${organizationId}/branches/${branchId}/working-hours`,
      )
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({
        days: [
          {
            dayOfWeek: 'SATURDAY',
            isClosed: false,
            periods: [
              { startMinute: 540, endMinute: 900, endsNextDay: false },
              { startMinute: 1080, endMinute: 60, endsNextDay: true },
            ],
          },
          {
            dayOfWeek: 'FRIDAY',
            isClosed: true,
            periods: [],
          },
        ],
      })
      .expect(200);

    const workingHoursRes = await request(server)
      .get(
        `/organizations/${organizationId}/branches/${branchId}/working-hours`,
      )
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .expect(200);
    expect(workingHoursRes.body.days).toHaveLength(2);
    expect(workingHoursRes.body.days[0].dayOfWeek).toBe('SATURDAY');

    // 5. Membership Invitations: Invite, Revoke, and Accept
    const createRevocableRes = await request(server)
      .post(`/organizations/${organizationId}/members/invitations`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({
        email: 'revoked-invitee@example.com',
        scope: 'ORGANIZATION',
      })
      .expect(201);
    const revocableInvitationId = createRevocableRes.body
      .membershipInvitationId as string;

    await request(server)
      .patch(
        `/organizations/${organizationId}/members/invitations/${revocableInvitationId}/revoke`,
      )
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .expect(200);

    await request(server)
      .post(`/organizations/${organizationId}/members/invitations`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({
        email: teammate.email,
        scope: 'BRANCH',
        branchId,
      })
      .expect(201);

    const rawAcceptanceToken = (
      tokenCreateSpy.mock.results.at(-1)?.value as { rawToken: string }
    ).rawToken;

    const invitationsList = await request(server)
      .get(`/organizations/${organizationId}/members/invitations`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .expect(200);
    expect(invitationsList.body.pagination.totalItems).toBe(2);

    const acceptRes = await request(server)
      .post('/membership-invitations/accept')
      .set('Authorization', `Bearer ${teammate.accessToken}`)
      .send({ token: rawAcceptanceToken })
      .expect(200);
    expect(acceptRes.body.organizationId).toBe(organizationId);
    expect(acceptRes.body.branchId).toBe(branchId);
    const teammateOrgMembershipId = acceptRes.body
      .organizationMembershipId as string;
    const teammateBranchMembershipId = acceptRes.body
      .branchMembershipId as string;

    // 6. Member Lifecycle & Owner Protection
    const membersList = await request(server)
      .get(`/organizations/${organizationId}/members`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .expect(200);
    expect(membersList.body.pagination.totalItems).toBe(2);

    const ownerMembership = membersList.body.items.find(
      (item: { userId: string }) => item.userId === owner.id,
    );

    // Owner membership cannot be suspended or removed
    await request(server)
      .patch(
        `/organizations/${organizationId}/members/${ownerMembership.id}/suspend`,
      )
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .expect(409);

    await request(server)
      .patch(
        `/organizations/${organizationId}/members/${ownerMembership.id}/remove`,
      )
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .expect(409);

    // Suspend and reactivate teammate branch membership
    await request(server)
      .patch(
        `/organizations/${organizationId}/branches/${branchId}/members/${teammateBranchMembershipId}/suspend`,
      )
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .expect(200);

    await request(server)
      .patch(
        `/organizations/${organizationId}/branches/${branchId}/members/${teammateBranchMembershipId}/activate`,
      )
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .expect(200);

    // Suspend and reactivate teammate organization membership
    await request(server)
      .patch(
        `/organizations/${organizationId}/members/${teammateOrgMembershipId}/suspend`,
      )
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .expect(200);

    await request(server)
      .patch(
        `/organizations/${organizationId}/members/${teammateOrgMembershipId}/activate`,
      )
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .expect(200);

    // 7. Transfer Ownership
    const transferRes = await request(server)
      .patch(`/organizations/${organizationId}/ownership`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ newOwnerUserId: teammate.id })
      .expect(200);
    expect(transferRes.body).toEqual({
      organizationId,
      ownerUserId: teammate.id,
    });

    // Former owner can no longer transfer ownership, new owner can rename the organization
    await request(server)
      .patch(`/organizations/${organizationId}/ownership`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ newOwnerUserId: owner.id })
      .expect(403);

    const updatedByNewOwner = await request(server)
      .patch(`/organizations/${organizationId}`)
      .set('Authorization', `Bearer ${teammate.accessToken}`)
      .send({ name: 'Tarkhineh New Owner' })
      .expect(200);
    expect(updatedByNewOwner.body.organizationId).toBe(organizationId);
  });
});
