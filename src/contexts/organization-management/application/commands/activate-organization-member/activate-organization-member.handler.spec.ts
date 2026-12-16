import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IdentityAccessUserLookup } from '../../../../identity-access/contracts/user-lookup.contract.js';
import {
  MEMBERSHIP_STATUS,
  ORGANIZATION_STATUS,
} from '../../../contracts/lifecycle-status.contract.js';
import { OrganizationMembership } from '../../../domain/entities/organization-membership.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationMemberUpdateForbiddenError } from '../../errors/organization-member-update-forbidden.error.js';
import { OrganizationMemberUserNotActiveError } from '../../errors/organization-member-user-not-active.error.js';
import { OrganizationMemberUserNotFoundError } from '../../errors/organization-member-user-not-found.error.js';
import { OrganizationMembershipInvalidTransitionError } from '../../errors/organization-membership-invalid-transition.error.js';
import { OrganizationMembershipNotFoundError } from '../../errors/organization-membership-not-found.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import { OrganizationSuspendedError } from '../../errors/organization-suspended.error.js';
import type { OrganizationLookupPort } from '../../ports/organization-lookup.port.js';
import type { OrganizationMemberManagementAuthorizationPort } from '../../ports/organization-member-management-authorization.port.js';
import type { OrganizationMembershipPort } from '../../ports/organization-membership.port.js';
import { ActivateOrganizationMemberCommand } from './activate-organization-member.command.js';
import { ActivateOrganizationMemberHandler } from './activate-organization-member.handler.js';

describe('ActivateOrganizationMemberHandler', () => {
  const membershipRepository = {
    save: vi.fn(),
    update: vi.fn(),
    findById: vi.fn(),
    findByOrganizationAndUser: vi.fn(),
  };

  const organizationLookup = {
    findStatusById: vi.fn(),
    findSummaryById: vi.fn(),
  };

  const memberManagementAuthorization = {
    canUpdateOrganizationMember: vi.fn(),
    canRemoveOrganizationMember: vi.fn(),
  };

  const userLookup = {
    findStatusById: vi.fn(),
  };

  let handler: ActivateOrganizationMemberHandler;

  function makeMembership(status: 'ACTIVE' | 'SUSPENDED' | 'REMOVED') {
    return OrganizationMembership.reconstitute({
      id: 'mem-1',
      organizationId: 'org-1',
      userId: 'user-1',
      status,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    organizationLookup.findStatusById.mockResolvedValue(
      ORGANIZATION_STATUS.ACTIVE,
    );
    memberManagementAuthorization.canUpdateOrganizationMember.mockResolvedValue(
      true,
    );
    userLookup.findStatusById.mockResolvedValue('ACTIVE');
    membershipRepository.update.mockResolvedValue(undefined);

    handler = new ActivateOrganizationMemberHandler(
      membershipRepository as unknown as OrganizationMembershipPort,
      organizationLookup as unknown as OrganizationLookupPort,
      memberManagementAuthorization as unknown as OrganizationMemberManagementAuthorizationPort,
      userLookup as unknown as IdentityAccessUserLookup,
    );
  });

  it('activates a suspended organization member when user is active', async () => {
    const membership = makeMembership(MEMBERSHIP_STATUS.SUSPENDED);
    membershipRepository.findById.mockResolvedValue(membership);

    const result = await handler.execute(
      new ActivateOrganizationMemberCommand('actor-1', 'org-1', 'mem-1'),
    );

    expect(result).toEqual({ organizationMembershipId: 'mem-1' });
    expect(membership.isActive()).toBe(true);
    expect(membershipRepository.update).toHaveBeenCalledWith(membership);
  });

  it('is idempotent when membership is already active', async () => {
    membershipRepository.findById.mockResolvedValue(
      makeMembership(MEMBERSHIP_STATUS.ACTIVE),
    );

    const result = await handler.execute(
      new ActivateOrganizationMemberCommand('actor-1', 'org-1', 'mem-1'),
    );

    expect(result).toEqual({ organizationMembershipId: 'mem-1' });
    expect(userLookup.findStatusById).not.toHaveBeenCalled();
    expect(membershipRepository.update).not.toHaveBeenCalled();
  });

  it('throws OrganizationMembershipInvalidTransitionError for removed membership', async () => {
    membershipRepository.findById.mockResolvedValue(
      makeMembership(MEMBERSHIP_STATUS.REMOVED),
    );

    await expect(
      handler.execute(
        new ActivateOrganizationMemberCommand('actor-1', 'org-1', 'mem-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationMembershipInvalidTransitionError);
  });

  it('throws OrganizationMemberUserNotFoundError when user no longer exists', async () => {
    membershipRepository.findById.mockResolvedValue(
      makeMembership(MEMBERSHIP_STATUS.SUSPENDED),
    );
    userLookup.findStatusById.mockResolvedValue(null);

    await expect(
      handler.execute(
        new ActivateOrganizationMemberCommand('actor-1', 'org-1', 'mem-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationMemberUserNotFoundError);
  });

  it('throws OrganizationMemberUserNotActiveError when user is not active', async () => {
    membershipRepository.findById.mockResolvedValue(
      makeMembership(MEMBERSHIP_STATUS.SUSPENDED),
    );
    userLookup.findStatusById.mockResolvedValue('SUSPENDED');

    await expect(
      handler.execute(
        new ActivateOrganizationMemberCommand('actor-1', 'org-1', 'mem-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationMemberUserNotActiveError);
  });

  it('throws OrganizationActorRequiredError, OrganizationNotFoundError, OrganizationSuspendedError, forbidden, and not found', async () => {
    await expect(
      handler.execute(
        new ActivateOrganizationMemberCommand(' ', 'org-1', 'mem-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationActorRequiredError);

    organizationLookup.findStatusById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new ActivateOrganizationMemberCommand('actor-1', 'org-1', 'mem-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationNotFoundError);

    organizationLookup.findStatusById.mockResolvedValueOnce(
      ORGANIZATION_STATUS.SUSPENDED,
    );
    await expect(
      handler.execute(
        new ActivateOrganizationMemberCommand('actor-1', 'org-1', 'mem-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationSuspendedError);

    memberManagementAuthorization.canUpdateOrganizationMember.mockResolvedValueOnce(
      false,
    );
    await expect(
      handler.execute(
        new ActivateOrganizationMemberCommand('actor-1', 'org-1', 'mem-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationMemberUpdateForbiddenError);

    membershipRepository.findById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new ActivateOrganizationMemberCommand('actor-1', 'org-1', 'mem-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationMembershipNotFoundError);
  });
});
