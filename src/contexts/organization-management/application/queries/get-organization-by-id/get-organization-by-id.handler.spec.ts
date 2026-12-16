import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import { OrganizationReadForbiddenError } from '../../errors/organization-read-forbidden.error.js';
import type { OrganizationReadAuthorizationPort } from '../../ports/organization-read-authorization.port.js';
import type { OrganizationReadPort } from '../../ports/organization-read.port.js';
import { GetOrganizationByIdHandler } from './get-organization-by-id.handler.js';
import { GetOrganizationByIdQuery } from './get-organization-by-id.query.js';

describe('GetOrganizationByIdHandler', () => {
  const organizationReadPort = {
    findById: vi.fn(),
    findPageForUser: vi.fn(),
  };

  const organizationReadAuthorization = {
    canReadOrganization: vi.fn(),
  };

  let handler: GetOrganizationByIdHandler;

  const sampleOrg = {
    id: 'org-1',
    name: 'Tarkhineh',
    slug: 'tarkhineh',
    ownerUserId: 'owner-1',
    status: 'ACTIVE' as const,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    organizationReadPort.findById.mockResolvedValue(sampleOrg);
    organizationReadAuthorization.canReadOrganization.mockResolvedValue(true);

    handler = new GetOrganizationByIdHandler(
      organizationReadPort as unknown as OrganizationReadPort,
      organizationReadAuthorization as unknown as OrganizationReadAuthorizationPort,
    );
  });

  it('returns organization read model when authorized', async () => {
    const result = await handler.execute(
      new GetOrganizationByIdQuery({
        actorUserId: 'member-1',
        organizationId: 'org-1',
      }),
    );

    expect(result).toEqual(sampleOrg);
  });

  it('allows the organization owner even when permission evaluator denies (e.g. suspended org)', async () => {
    organizationReadPort.findById.mockResolvedValue({
      ...sampleOrg,
      status: 'SUSPENDED',
    });
    organizationReadAuthorization.canReadOrganization.mockResolvedValue(false);

    const result = await handler.execute(
      new GetOrganizationByIdQuery({
        actorUserId: 'owner-1',
        organizationId: 'org-1',
      }),
    );

    expect(result.id).toBe('org-1');
  });

  it('throws OrganizationReadForbiddenError when neither authorized nor owner', async () => {
    organizationReadAuthorization.canReadOrganization.mockResolvedValue(false);

    await expect(
      handler.execute(
        new GetOrganizationByIdQuery({
          actorUserId: 'stranger',
          organizationId: 'org-1',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationReadForbiddenError);
  });

  it('throws OrganizationActorRequiredError and OrganizationNotFoundError', async () => {
    await expect(
      handler.execute(
        new GetOrganizationByIdQuery({
          actorUserId: ' ',
          organizationId: 'org-1',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationActorRequiredError);

    organizationReadPort.findById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new GetOrganizationByIdQuery({
          actorUserId: 'owner-1',
          organizationId: 'missing',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationNotFoundError);
  });
});
