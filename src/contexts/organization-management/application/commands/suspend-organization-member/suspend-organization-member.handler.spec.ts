import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MEMBERSHIP_STATUS,
  ORGANIZATION_STATUS,
} from '../../../contracts/lifecycle-status.contract.js';
import { Organization } from '../../../domain/entities/organization.js';
import { OrganizationMembership } from '../../../domain/entities/organization-membership.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationMemberUpdateForbiddenError } from '../../errors/organization-member-update-forbidden.error.js';
import { OrganizationMembershipInvalidTransitionError } from '../../errors/organization-membership-invalid-transition.error.js';
import { OrganizationMembershipNotFoundError } from '../../errors/organization-membership-not-found.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import { OrganizationOwnerMembershipProtectedError } from '../../errors/organization-owner-membership-protected.error.js';
import { OrganizationSuspendedError } from '../../errors/organization-suspended.error.js';
import type { OrganizationMemberManagementAuthorizationPort } from '../../ports/organization-member-management-authorization.port.js';
import type { OrganizationMembershipPort } from '../../ports/organization-membership.port.js';
import type { OrganizationRepository } from '../../ports/organization-repository.port.js';
import { SuspendOrganizationMemberCommand } from './suspend-organization-member.command.js';
import { SuspendOrganizationMemberHandler } from './suspend-organization-member.handler.js';

describe('SuspendOrganizationMemberHandler', () => {
  const membershipRepository = {
    save: vi.fn(),
    update: vi.fn(),
    findById: vi.fn(),
    findByOrganizationAndUser: vi.fn(),
  };

  const organizationRepository = {
    save: vi.fn(),
    update: vi.fn(),
    findById: vi.fn(),
    existsBySlug: vi.fn(),
  };

  const memberManagementAuthorization = {
    canUpdateOrganizationMember: vi.fn(),
    canRemoveOrganizationMember: vi.fn(),
  };

  let handler: SuspendOrganizationMemberHandler;

  function makeOrg(
    status: 'ACTIVE' | 'SUSPENDED' = ORGANIZATION_STATUS.ACTIVE,
  ) {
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

  function makeMembership(
    userId: string,
    status: 'ACTIVE' | 'SUSPENDED' | 'REMOVED',
  ) {
    return OrganizationMembership.reconstitute({
      id: 'mem-1',
      organizationId: 'org-1',
      userId,
      status,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    organizationRepository.findById.mockResolvedValue(makeOrg());
    memberManagementAuthorization.canUpdateOrganizationMember.mockResolvedValue(
      true,
    );
    membershipRepository.update.mockResolvedValue(undefined);

    handler = new SuspendOrganizationMemberHandler(
      membershipRepository as unknown as OrganizationMembershipPort,
      organizationRepository as unknown as OrganizationRepository,
      memberManagementAuthorization as unknown as OrganizationMemberManagementAuthorizationPort,
    );
  });

  it('suspends an active non-owner organization member', async () => {
    const membership = makeMembership('member-1', MEMBERSHIP_STATUS.ACTIVE);
    membershipRepository.findById.mockResolvedValue(membership);

    const result = await handler.execute(
      new SuspendOrganizationMemberCommand('actor-1', 'org-1', 'mem-1'),
    );

    expect(result).toEqual({ organizationMembershipId: 'mem-1' });
    expect(membership.isSuspended()).toBe(true);
    expect(membershipRepository.update).toHaveBeenCalledWith(membership);
  });

  it('protects the organization owner from suspension', async () => {
    membershipRepository.findById.mockResolvedValue(
      makeMembership('owner-1', MEMBERSHIP_STATUS.ACTIVE),
    );

    await expect(
      handler.execute(
        new SuspendOrganizationMemberCommand('actor-1', 'org-1', 'mem-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationOwnerMembershipProtectedError);

    expect(membershipRepository.update).not.toHaveBeenCalled();
  });

  it('is idempotent when membership is already suspended', async () => {
    membershipRepository.findById.mockResolvedValue(
      makeMembership('member-1', MEMBERSHIP_STATUS.SUSPENDED),
    );

    const result = await handler.execute(
      new SuspendOrganizationMemberCommand('actor-1', 'org-1', 'mem-1'),
    );

    expect(result).toEqual({ organizationMembershipId: 'mem-1' });
    expect(membershipRepository.update).not.toHaveBeenCalled();
  });

  it('throws OrganizationMembershipInvalidTransitionError when membership is removed', async () => {
    membershipRepository.findById.mockResolvedValue(
      makeMembership('member-1', MEMBERSHIP_STATUS.REMOVED),
    );

    await expect(
      handler.execute(
        new SuspendOrganizationMemberCommand('actor-1', 'org-1', 'mem-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationMembershipInvalidTransitionError);
  });

  it('validates actor, org existence/status, authorization, and membership existence', async () => {
    await expect(
      handler.execute(
        new SuspendOrganizationMemberCommand(' ', 'org-1', 'mem-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationActorRequiredError);

    organizationRepository.findById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new SuspendOrganizationMemberCommand('actor-1', 'org-1', 'mem-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationNotFoundError);

    organizationRepository.findById.mockResolvedValueOnce(
      makeOrg(ORGANIZATION_STATUS.SUSPENDED),
    );
    await expect(
      handler.execute(
        new SuspendOrganizationMemberCommand('actor-1', 'org-1', 'mem-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationSuspendedError);

    memberManagementAuthorization.canUpdateOrganizationMember.mockResolvedValueOnce(
      false,
    );
    await expect(
      handler.execute(
        new SuspendOrganizationMemberCommand('actor-1', 'org-1', 'mem-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationMemberUpdateForbiddenError);

    membershipRepository.findById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new SuspendOrganizationMemberCommand('actor-1', 'org-1', 'mem-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationMembershipNotFoundError);
  });
});
