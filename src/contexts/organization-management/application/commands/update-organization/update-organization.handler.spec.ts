import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Organization } from '../../../domain/entities/organization.js';
import { InvalidOrganizationDataError } from '../../../domain/errors/invalid-organization-data.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import { OrganizationSuspendedError } from '../../errors/organization-suspended.error.js';
import { OrganizationUpdateForbiddenError } from '../../errors/organization-update-forbidden.error.js';
import type { OrganizationUpdateAuthorizationPort } from '../../ports/organization-update-authorization.port.js';
import type { OrganizationRepository } from '../../ports/organization-repository.port.js';
import { UpdateOrganizationCommand } from './update-organization.command.js';
import { UpdateOrganizationHandler } from './update-organization.handler.js';

describe('UpdateOrganizationHandler', () => {
  const organizationRepository = {
    save: vi.fn(),
    update: vi.fn(),
    findById: vi.fn(),
    existsBySlug: vi.fn(),
  };

  const organizationUpdateAuthorization = {
    canUpdateOrganization: vi.fn(),
  };

  let handler: UpdateOrganizationHandler;

  function makeActiveOrg(id = 'org-1') {
    return Organization.reconstitute({
      id,
      name: 'Old Name',
      slug: 'old-name',
      ownerUserId: 'owner-1',
      status: 'ACTIVE',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    organizationUpdateAuthorization.canUpdateOrganization.mockResolvedValue(
      true,
    );
    organizationRepository.update.mockResolvedValue(undefined);
    handler = new UpdateOrganizationHandler(
      organizationRepository as unknown as OrganizationRepository,
      organizationUpdateAuthorization as unknown as OrganizationUpdateAuthorizationPort,
    );
  });

  it('renames and updates an active authorized organization', async () => {
    const org = makeActiveOrg();
    organizationRepository.findById.mockResolvedValue(org);

    const result = await handler.execute(
      new UpdateOrganizationCommand('  owner-1  ', '  org-1  ', {
        name: '  New Tarkhineh  ',
      }),
    );

    expect(result).toEqual({ organizationId: 'org-1' });
    expect(
      organizationUpdateAuthorization.canUpdateOrganization,
    ).toHaveBeenCalledWith({
      actorUserId: 'owner-1',
      organizationId: 'org-1',
    });
    expect(org.name).toBe('New Tarkhineh');
    expect(organizationRepository.update).toHaveBeenCalledWith(org);
  });

  it('throws OrganizationActorRequiredError when actorUserId is blank', async () => {
    await expect(
      handler.execute(
        new UpdateOrganizationCommand('   ', 'org-1', { name: 'Valid' }),
      ),
    ).rejects.toBeInstanceOf(OrganizationActorRequiredError);

    expect(organizationRepository.findById).not.toHaveBeenCalled();
  });

  it('throws OrganizationNotFoundError when organization does not exist', async () => {
    organizationRepository.findById.mockResolvedValue(null);

    await expect(
      handler.execute(
        new UpdateOrganizationCommand('owner-1', 'missing-org', {
          name: 'Valid',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationNotFoundError);
  });

  it('throws OrganizationSuspendedError when organization is suspended', async () => {
    const suspendedOrg = Organization.reconstitute({
      id: 'org-1',
      name: 'Suspended Org',
      slug: 'suspended-org',
      ownerUserId: 'owner-1',
      status: 'SUSPENDED',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    organizationRepository.findById.mockResolvedValue(suspendedOrg);

    await expect(
      handler.execute(
        new UpdateOrganizationCommand('owner-1', 'org-1', { name: 'New Name' }),
      ),
    ).rejects.toBeInstanceOf(OrganizationSuspendedError);

    expect(
      organizationUpdateAuthorization.canUpdateOrganization,
    ).not.toHaveBeenCalled();
    expect(organizationRepository.update).not.toHaveBeenCalled();
  });

  it('throws OrganizationUpdateForbiddenError when authorization denies', async () => {
    organizationRepository.findById.mockResolvedValue(makeActiveOrg());
    organizationUpdateAuthorization.canUpdateOrganization.mockResolvedValue(
      false,
    );

    await expect(
      handler.execute(
        new UpdateOrganizationCommand('user-2', 'org-1', { name: 'New Name' }),
      ),
    ).rejects.toBeInstanceOf(OrganizationUpdateForbiddenError);

    expect(organizationRepository.update).not.toHaveBeenCalled();
  });

  it('propagates domain InvalidOrganizationDataError when name is invalid', async () => {
    organizationRepository.findById.mockResolvedValue(makeActiveOrg());

    await expect(
      handler.execute(
        new UpdateOrganizationCommand('owner-1', 'org-1', { name: '   ' }),
      ),
    ).rejects.toBeInstanceOf(InvalidOrganizationDataError);

    expect(organizationRepository.update).not.toHaveBeenCalled();
  });
});
