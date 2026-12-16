import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ORGANIZATION_STATUS } from '../../../contracts/lifecycle-status.contract.js';
import { MembershipInvitation } from '../../../domain/entities/membership-invitation.js';
import { MEMBERSHIP_INVITATION_SCOPE } from '../../../domain/types/membership-invitation-scope.js';
import { MEMBERSHIP_INVITATION_STATUS } from '../../../domain/types/membership-invitation-status.js';
import { MembershipInvitationExpiredError } from '../../errors/membership-invitation-expired.error.js';
import { MembershipInvitationNotFoundError } from '../../errors/membership-invitation-not-found.error.js';
import { MembershipInvitationNotPendingError } from '../../errors/membership-invitation-not-pending.error.js';
import { MembershipInvitationRevocationForbiddenError } from '../../errors/membership-invitation-revocation-forbidden.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import { OrganizationSuspendedError } from '../../errors/organization-suspended.error.js';
import type { MembershipInvitationAuthorizationPort } from '../../ports/membership-invitation-authorization.port.js';
import type { MembershipInvitationPort } from '../../ports/membership-invitation.port.js';
import type { OrganizationLookupPort } from '../../ports/organization-lookup.port.js';
import { RevokeMembershipInvitationCommand } from './revoke-membership-invitation.command.js';
import { RevokeMembershipInvitationHandler } from './revoke-membership-invitation.handler.js';

describe('RevokeMembershipInvitationHandler', () => {
  const invitationRepository = {
    findById: vi.fn(),
    findByTokenHash: vi.fn(),
    findPendingByOrganizationAndEmail: vi.fn(),
    findPendingByBranchAndEmail: vi.fn(),
    save: vi.fn(),
    update: vi.fn(),
  };

  const organizationLookup = {
    findStatusById: vi.fn(),
    findSummaryById: vi.fn(),
  };

  const invitationAuthorization = {
    canCreateMembershipInvitation: vi.fn(),
    canRevokeMembershipInvitation: vi.fn(),
    canReadMembershipInvitations: vi.fn(),
  };

  let handler: RevokeMembershipInvitationHandler;

  function makeInvitation(
    status: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED' = 'PENDING',
    scope: 'ORGANIZATION' | 'BRANCH' = MEMBERSHIP_INVITATION_SCOPE.ORGANIZATION,
    expiresAt = new Date(Date.now() + 3_600_000),
  ) {
    return MembershipInvitation.reconstitute({
      id: 'inv-1',
      organizationId: 'org-1',
      branchId: scope === 'BRANCH' ? 'branch-1' : null,
      scope,
      email: 'member@example.com',
      tokenHash: 'a'.repeat(64),
      status,
      expiresAt,
      inviterUserId: 'inviter-1',
      acceptedByUserId: status === 'ACCEPTED' ? 'user-2' : null,
      acceptedAt:
        status === 'ACCEPTED' ? new Date('2026-01-02T00:00:00.000Z') : null,
      revokedAt:
        status === 'REVOKED' ? new Date('2026-01-02T00:00:00.000Z') : null,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-02T00:00:00.000Z'),
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    organizationLookup.findStatusById.mockResolvedValue(
      ORGANIZATION_STATUS.ACTIVE,
    );
    invitationAuthorization.canRevokeMembershipInvitation.mockResolvedValue(
      true,
    );
    invitationRepository.update.mockResolvedValue(undefined);

    handler = new RevokeMembershipInvitationHandler(
      invitationRepository as unknown as MembershipInvitationPort,
      organizationLookup as unknown as OrganizationLookupPort,
      invitationAuthorization as unknown as MembershipInvitationAuthorizationPort,
    );
  });

  it('revokes a pending organization invitation and updates repository', async () => {
    const invitation = makeInvitation('PENDING', 'ORGANIZATION');
    invitationRepository.findById.mockResolvedValue(invitation);

    const result = await handler.execute(
      new RevokeMembershipInvitationCommand('actor-1', 'org-1', 'inv-1'),
    );

    expect(result).toEqual({ membershipInvitationId: 'inv-1' });
    expect(invitationAuthorization.canRevokeMembershipInvitation).toHaveBeenCalledWith({
      actorUserId: 'actor-1',
      organizationId: 'org-1',
      scope: MEMBERSHIP_INVITATION_SCOPE.ORGANIZATION,
    });
    expect(invitation.status).toBe(MEMBERSHIP_INVITATION_STATUS.REVOKED);
    expect(invitationRepository.update).toHaveBeenCalledWith(invitation);
  });

  it('checks branch scope authorization for branch invitations', async () => {
    const invitation = makeInvitation('PENDING', 'BRANCH');
    invitationRepository.findById.mockResolvedValue(invitation);

    await handler.execute(
      new RevokeMembershipInvitationCommand('actor-1', 'org-1', 'inv-1'),
    );

    expect(invitationAuthorization.canRevokeMembershipInvitation).toHaveBeenCalledWith({
      actorUserId: 'actor-1',
      organizationId: 'org-1',
      scope: MEMBERSHIP_INVITATION_SCOPE.BRANCH,
      branchId: 'branch-1',
    });
  });

  it('is idempotent when invitation is already revoked', async () => {
    invitationRepository.findById.mockResolvedValue(makeInvitation('REVOKED'));

    const result = await handler.execute(
      new RevokeMembershipInvitationCommand('actor-1', 'org-1', 'inv-1'),
    );

    expect(result).toEqual({ membershipInvitationId: 'inv-1' });
    expect(invitationRepository.update).not.toHaveBeenCalled();
  });

  it('marks overdue pending invitation as expired and throws MembershipInvitationExpiredError', async () => {
    const overdue = makeInvitation(
      'PENDING',
      'ORGANIZATION',
      new Date(Date.now() - 10_000),
    );
    invitationRepository.findById.mockResolvedValue(overdue);

    await expect(
      handler.execute(
        new RevokeMembershipInvitationCommand('actor-1', 'org-1', 'inv-1'),
      ),
    ).rejects.toBeInstanceOf(MembershipInvitationExpiredError);

    expect(overdue.status).toBe(MEMBERSHIP_INVITATION_STATUS.EXPIRED);
    expect(invitationRepository.update).toHaveBeenCalledWith(overdue);
  });

  it('throws MembershipInvitationNotPendingError when already accepted', async () => {
    invitationRepository.findById.mockResolvedValue(makeInvitation('ACCEPTED'));

    await expect(
      handler.execute(
        new RevokeMembershipInvitationCommand('actor-1', 'org-1', 'inv-1'),
      ),
    ).rejects.toBeInstanceOf(MembershipInvitationNotPendingError);
  });

  it('validates actor, organization, invitation, and authorization preconditions', async () => {
    await expect(
      handler.execute(
        new RevokeMembershipInvitationCommand(' ', 'org-1', 'inv-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationActorRequiredError);

    organizationLookup.findStatusById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new RevokeMembershipInvitationCommand('actor-1', 'org-1', 'inv-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationNotFoundError);

    organizationLookup.findStatusById.mockResolvedValueOnce(
      ORGANIZATION_STATUS.SUSPENDED,
    );
    await expect(
      handler.execute(
        new RevokeMembershipInvitationCommand('actor-1', 'org-1', 'inv-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationSuspendedError);

    invitationRepository.findById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new RevokeMembershipInvitationCommand('actor-1', 'org-1', 'inv-1'),
      ),
    ).rejects.toBeInstanceOf(MembershipInvitationNotFoundError);

    invitationRepository.findById.mockResolvedValueOnce(makeInvitation());
    invitationAuthorization.canRevokeMembershipInvitation.mockResolvedValueOnce(
      false,
    );
    await expect(
      handler.execute(
        new RevokeMembershipInvitationCommand('actor-1', 'org-1', 'inv-1'),
      ),
    ).rejects.toBeInstanceOf(MembershipInvitationRevocationForbiddenError);
  });
});
