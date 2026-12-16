import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '../../../../generated/prisma/client.js';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import { DependencyUnavailableError } from '../../../../shared/application/errors/dependency-unavailable.error.js';
import { OrganizationSlugAlreadyExistsError } from '../../application/errors/organization-slug-already-exists.error.js';
import { Organization } from '../../domain/entities/organization.js';
import { PrismaOrganizationRepository } from './prisma-organization.repository.js';

describe('PrismaOrganizationRepository', () => {
  const prisma = {
    organization: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
  };

  let repository: PrismaOrganizationRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    repository = new PrismaOrganizationRepository(
      prisma as unknown as PrismaService,
    );
  });

  function makeOrganization() {
    return Organization.reconstitute({
      id: 'org-1',
      name: 'Tarkhineh',
      slug: 'tarkhineh',
      ownerUserId: 'owner-1',
      status: 'ACTIVE',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-02T00:00:00.000Z'),
    });
  }

  it('existsBySlug returns true when organization record exists and false when null', async () => {
    prisma.organization.findUnique.mockResolvedValueOnce({ id: 'org-1' });
    await expect(repository.existsBySlug('tarkhineh')).resolves.toBe(true);

    prisma.organization.findUnique.mockResolvedValueOnce(null);
    await expect(repository.existsBySlug('missing')).resolves.toBe(false);
  });

  it('save persists organization and maps slug P2002 to OrganizationSlugAlreadyExistsError', async () => {
    const org = makeOrganization();
    prisma.organization.create.mockResolvedValueOnce({});

    await repository.save(org);

    expect(prisma.organization.create).toHaveBeenCalledWith({
      data: {
        id: 'org-1',
        name: 'Tarkhineh',
        slug: 'tarkhineh',
        ownerUserId: 'owner-1',
        status: 'ACTIVE',
        createdAt: org.createdAt,
        updatedAt: org.updatedAt,
      },
    });

    const p2002Slug = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed on the fields: (`slug`)',
      {
        code: 'P2002',
        clientVersion: '7.10.1',
        meta: { target: ['slug'] },
      },
    );
    prisma.organization.create.mockRejectedValueOnce(p2002Slug);

    await expect(repository.save(org)).rejects.toBeInstanceOf(
      OrganizationSlugAlreadyExistsError,
    );
  });

  it('findById reconstitutes persisted organization and returns null when missing', async () => {
    const persisted = {
      id: 'org-1',
      name: 'Tarkhineh',
      slug: 'tarkhineh',
      ownerUserId: 'owner-1',
      status: 'ACTIVE' as const,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-02T00:00:00.000Z'),
    };
    prisma.organization.findUnique.mockResolvedValueOnce(persisted);

    const found = await repository.findById('org-1');
    expect(found).toBeInstanceOf(Organization);
    expect(found?.id).toBe('org-1');
    expect(found?.slug).toBe('tarkhineh');

    prisma.organization.findUnique.mockResolvedValueOnce(null);
    await expect(repository.findById('missing')).resolves.toBeNull();
  });

  it('update persists mutable organization fields and translates database errors', async () => {
    const org = makeOrganization();
    org.rename('New Name');
    prisma.organization.update.mockResolvedValueOnce({});

    await repository.update(org);

    expect(prisma.organization.update).toHaveBeenCalledWith({
      where: { id: 'org-1' },
      data: {
        name: 'New Name',
        ownerUserId: 'owner-1',
        status: 'ACTIVE',
        updatedAt: org.updatedAt,
      },
    });

    const connectivityError = Object.assign(new Error('Database unreachable'), {
      code: 'ECONNREFUSED',
    });
    prisma.organization.update.mockRejectedValueOnce(connectivityError);
    await expect(repository.update(org)).rejects.toBeInstanceOf(
      DependencyUnavailableError,
    );
  });
});
