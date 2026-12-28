import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Organization } from '../../../domain/entities/organization.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import { OrganizationUpdateForbiddenError } from '../../errors/organization-update-forbidden.error.js';
import type { OrganizationUpdateAuthorizationPort } from '../../ports/organization-update-authorization.port.js';
import type { OrganizationRepository } from '../../ports/organization-repository.port.js';
import { ActivateOrganizationCommand } from './activate-organization.command.js';
import { ActivateOrganizationHandler } from './activate-organization.handler.js';

describe('ActivateOrganizationHandler', () => {
  const organizationRepository = {
    save: vi.fn(),
    update: vi.fn(),
    findById: vi.fn(),
    existsBySlug: vi.fn(),
  };

  const organizationUpdateAuthorization = {
    canUpdateOrganization: vi.fn(),
  };

  let handler: ActivateOrganizationHandler;

  function makeOrg(status: 'ACTIVE' | 'SUSPENDED') {
    return Organization.reconstitute({
      id: 'org-1',
      name: 'Tarkhineh',
      slug: 'tarkhineh',
      ownerUserId: 'owner-1',
      status,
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
    handler = new ActivateOrganizationHandler(
      organizationRepository as unknown as OrganizationRepository,
      organizationUpdateAuthorization as unknown as OrganizationUpdateAuthorizationPort,
    );
  });

  it('allows the organization owner to reactivate a suspended organization directly', async () => {
    const org = makeOrg('SUSPENDED');
    organizationRepository.findById.mockResolvedValue(org);

    const result = await handler.execute(
      new ActivateOrganizationCommand('  owner-1  ', '  org-1  '),
    );

    expect(result).toEqual({ organizationId: 'org-1' });
    expect(org.isActive()).toBe(true);
    expect(organizationRepository.update).toHaveBeenCalledWith(org);
    expect(
      organizationUpdateAuthorization.canUpdateOrganization,
    ).not.toHaveBeenCalled();
  });

  it('denies non-owner activation of a suspended organization', async () => {
    const org = makeOrg('SUSPENDED');
    organizationRepository.findById.mockResolvedValue(org);

    await expect(
      handler.execute(new ActivateOrganizationCommand('other-user', 'org-1')),
    ).rejects.toBeInstanceOf(OrganizationUpdateForbiddenError);

    expect(org.isSuspended()).toBe(true);
    expect(organizationRepository.update).not.toHaveBeenCalled();
  });

  it('is idempotent for an already active authorized user without extra persistence', async () => {
    const org = makeOrg('ACTIVE');
    organizationRepository.findById.mockResolvedValue(org);

    const result = await handler.execute(
      new ActivateOrganizationCommand('manager-1', 'org-1'),
    );

    expect(result).toEqual({ organizationId: 'org-1' });
    expect(
      organizationUpdateAuthorization.canUpdateOrganization,
    ).toHaveBeenCalledWith({
      actorUserId: 'manager-1',
      organizationId: 'org-1',
    });
    expect(organizationRepository.update).not.toHaveBeenCalled();
  });

  it('denies unauthorized actor when organization is already active', async () => {
    organizationRepository.findById.mockResolvedValue(makeOrg('ACTIVE'));
    organizationUpdateAuthorization.canUpdateOrganization.mockResolvedValue(
      false,
    );

    await expect(
      handler.execute(new ActivateOrganizationCommand('stranger', 'org-1')),
    ).rejects.toBeInstanceOf(OrganizationUpdateForbiddenError);
  });

  it('throws OrganizationActorRequiredError when actorUserId is blank', async () => {
    await expect(
      handler.execute(new ActivateOrganizationCommand('  ', 'org-1')),
    ).rejects.toBeInstanceOf(OrganizationActorRequiredError);
  });

  it('throws OrganizationNotFoundError when organization does not exist', async () => {
    organizationRepository.findById.mockResolvedValue(null);

    await expect(
      handler.execute(new ActivateOrganizationCommand('owner-1', 'org-1')),
    ).rejects.toBeInstanceOf(OrganizationNotFoundError);
  });
});
