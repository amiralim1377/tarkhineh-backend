import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SecureTokenFactory } from '../../../../../shared/application/ports/secure-token-factory.port.js';
import {
  BRANCH_STATUS,
  MEMBERSHIP_STATUS,
  ORGANIZATION_STATUS,
} from '../../../contracts/lifecycle-status.contract.js';
import { Branch } from '../../../domain/entities/branch.js';
import { BranchMembership } from '../../../domain/entities/branch-membership.js';
import { MembershipInvitation } from '../../../domain/entities/membership-invitation.js';
import { OrganizationMembership } from '../../../domain/entities/organization-membership.js';
import { MEMBERSHIP_INVITATION_SCOPE } from '../../../domain/types/membership-invitation-scope.js';
import { BranchInactiveError } from '../../errors/branch-inactive.error.js';
import { BranchMembershipInvalidTransitionError } from '../../errors/branch-membership-invalid-transition.error.js';
import { BranchNotFoundError } from '../../errors/branch-not-found.error.js';
import { MembershipInvitationEmailMismatchError } from '../../errors/membership-invitation-email-mismatch.error.js';
import { MembershipInvitationExpiredError } from '../../errors/membership-invitation-expired.error.js';
import { MembershipInvitationNotFoundError } from '../../errors/membership-invitation-not-found.error.js';
import { MembershipInvitationNotPendingError } from '../../errors/membership-invitation-not-pending.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationMemberUserNotActiveError } from '../../errors/organization-member-user-not-active.error.js';
import { OrganizationMemberUserNotFoundError } from '../../errors/organization-member-user-not-found.error.js';
import { OrganizationMembershipNotActiveError } from '../../errors/organization-membership-not-active.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import { OrganizationSuspendedError } from '../../errors/organization-suspended.error.js';
import { UserEmailNotVerifiedError } from '../../errors/user-email-not-verified.error.js';
import type { BranchRepository } from '../../ports/branch.repository.js';
import type {
  MembershipInvitationAcceptanceUnitOfWork,
  MembershipInvitationAcceptanceUnitOfWorkContext,
} from '../../ports/membership-invitation-acceptance-unit-of-work.port.js';
import type { OrganizationLookupPort } from '../../ports/organization-lookup.port.js';
import type { UserIdentityReaderPort } from '../../ports/user-identity-reader.port.js';
import { AcceptMembershipInvitationCommand } from './accept-membership-invitation.command.js';
import { AcceptMembershipInvitationHandler } from './accept-membership-invitation.handler.js';

describe('AcceptMembershipInvitationHandler', () => {
  const membershipInvitationRepository = {
    findById: vi.fn(),
    findByTokenHash: vi.fn(),
    findPendingByOrganizationAndEmail: vi.fn(),
    findPendingByBranchAndEmail: vi.fn(),
    save: vi.fn(),
    update: vi.fn(),
  };

  const organizationMembershipRepository = {
    save: vi.fn(),
    update: vi.fn(),
    findById: vi.fn(),
    findByOrganizationAndUser: vi.fn(),
  };

  const branchMembershipRepository = {
    save: vi.fn(),
    update: vi.fn(),
    findById: vi.fn(),
    findByBranchAndOrganizationMembership: vi.fn(),
  };

  const uowContext: MembershipInvitationAcceptanceUnitOfWorkContext = {
    membershipInvitationRepository,
    organizationMembershipRepository,
    branchMembershipRepository,
  };

  const unitOfWork: MembershipInvitationAcceptanceUnitOfWork = {
    execute: vi.fn(async (operation) => operation(uowContext)),
  };

  const organizationLookup = {
    findStatusById: vi.fn(),
    findSummaryById: vi.fn(),
  };

  const branchRepository = {
    save: vi.fn(),
    update: vi.fn(),
    findById: vi.fn(),
    existsBySlug: vi.fn(),
  };

  const userIdentityReader = {
    findById: vi.fn(),
  };

  const secureTokenFactory: SecureTokenFactory = {
    create: vi.fn(),
    hash: vi.fn(() => 'h'.repeat(64)),
  };

  let handler: AcceptMembershipInvitationHandler;

  function makeInvitation(
    scope: 'ORGANIZATION' | 'BRANCH' = MEMBERSHIP_INVITATION_SCOPE.ORGANIZATION,
    status: 'PENDING' | 'ACCEPTED' | 'EXPIRED' = 'PENDING',
    expiresAt = new Date(Date.now() + 3_600_000),
  ) {
    return MembershipInvitation.reconstitute({
      id: 'inv-1',
      organizationId: 'org-1',
      branchId: scope === 'BRANCH' ? 'branch-1' : null,
      scope,
      email: 'invitee@example.com',
      tokenHash: 'h'.repeat(64),
      status,
      expiresAt,
      inviterUserId: 'inviter-1',
      acceptedByUserId: status === 'ACCEPTED' ? 'user-1' : null,
      acceptedAt:
        status === 'ACCEPTED' ? new Date('2026-01-02T00:00:00.000Z') : null,
      revokedAt: null,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-02T00:00:00.000Z'),
    });
  }

  function makeBranch(status: 'ACTIVE' | 'INACTIVE' = BRANCH_STATUS.ACTIVE) {
    return Branch.reconstitute({
      id: 'branch-1',
      organizationId: 'org-1',
      nameFa: 'شعبه ونک',
      nameEn: 'Vanak',
      slug: 'vanak',
      phoneNumber: null,
      addressFa: 'تهران',
      addressEn: null,
      cityFa: 'تهران',
      cityEn: null,
      postalCode: null,
      countryCode: 'IR',
      latitude: null,
      longitude: null,
      timeZoneId: 'Asia/Tehran',
      status,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    userIdentityReader.findById.mockResolvedValue({
      id: 'user-1',
      email: 'Invitee@Example.com',
      emailVerified: true,
      status: 'ACTIVE',
    });
    vi.mocked(secureTokenFactory.hash).mockReturnValue('h'.repeat(64));
    organizationLookup.findStatusById.mockResolvedValue(
      ORGANIZATION_STATUS.ACTIVE,
    );
    branchRepository.findById.mockResolvedValue(makeBranch());
    organizationMembershipRepository.findByOrganizationAndUser.mockResolvedValue(
      null,
    );
    branchMembershipRepository.findByBranchAndOrganizationMembership.mockResolvedValue(
      null,
    );
    membershipInvitationRepository.update.mockResolvedValue(undefined);
    organizationMembershipRepository.save.mockResolvedValue(undefined);
    organizationMembershipRepository.update.mockResolvedValue(undefined);
    branchMembershipRepository.save.mockResolvedValue(undefined);
    branchMembershipRepository.update.mockResolvedValue(undefined);
    vi.mocked(unitOfWork.execute).mockImplementation(async (operation) =>
      operation(uowContext),
    );

    handler = new AcceptMembershipInvitationHandler(
      unitOfWork,
      organizationLookup as unknown as OrganizationLookupPort,
      branchRepository as unknown as BranchRepository,
      userIdentityReader as unknown as UserIdentityReaderPort,
      secureTokenFactory,
    );
  });

  it('accepts an organization-scoped invitation and creates active OrganizationMembership', async () => {
    membershipInvitationRepository.findByTokenHash.mockResolvedValue(
      makeInvitation(MEMBERSHIP_INVITATION_SCOPE.ORGANIZATION),
    );

    const result = await handler.execute(
      new AcceptMembershipInvitationCommand('user-1', 'raw-token'),
    );

    expect(result).toEqual({
      organizationId: 'org-1',
      branchId: null,
      organizationMembershipId: expect.any(String),
      branchMembershipId: null,
    });
    expect(membershipInvitationRepository.update).toHaveBeenCalledTimes(1);
    expect(organizationMembershipRepository.save).toHaveBeenCalledTimes(1);
    expect(branchMembershipRepository.save).not.toHaveBeenCalled();
  });

  it('accepts a branch-scoped invitation and creates both OrganizationMembership and BranchMembership', async () => {
    membershipInvitationRepository.findByTokenHash.mockImplementation(
      async () => makeInvitation(MEMBERSHIP_INVITATION_SCOPE.BRANCH),
    );

    const result = await handler.execute(
      new AcceptMembershipInvitationCommand('user-1', 'raw-token'),
    );

    expect(result).toEqual({
      organizationId: 'org-1',
      branchId: 'branch-1',
      organizationMembershipId: expect.any(String),
      branchMembershipId: expect.any(String),
    });
    expect(organizationMembershipRepository.save).toHaveBeenCalledTimes(1);
    expect(branchMembershipRepository.save).toHaveBeenCalledTimes(1);
  });

  it('activates existing INVITED organization and branch memberships', async () => {
    const invitedOrgMem = OrganizationMembership.reconstitute({
      id: 'om-existing',
      organizationId: 'org-1',
      userId: 'user-1',
      status: MEMBERSHIP_STATUS.INVITED,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    const invitedBranchMem = BranchMembership.reconstitute({
      id: 'bm-existing',
      organizationId: 'org-1',
      branchId: 'branch-1',
      organizationMembershipId: 'om-existing',
      status: MEMBERSHIP_STATUS.INVITED,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    membershipInvitationRepository.findByTokenHash.mockImplementation(
      async () => makeInvitation(MEMBERSHIP_INVITATION_SCOPE.BRANCH),
    );
    organizationMembershipRepository.findByOrganizationAndUser.mockResolvedValue(
      invitedOrgMem,
    );
    branchMembershipRepository.findByBranchAndOrganizationMembership.mockResolvedValue(
      invitedBranchMem,
    );

    const result = await handler.execute(
      new AcceptMembershipInvitationCommand('user-1', 'raw-token'),
    );

    expect(result.organizationMembershipId).toBe('om-existing');
    expect(result.branchMembershipId).toBe('bm-existing');
    expect(invitedOrgMem.isActive()).toBe(true);
    expect(invitedBranchMem.isActive()).toBe(true);
    expect(organizationMembershipRepository.update).toHaveBeenCalledWith(
      invitedOrgMem,
    );
    expect(branchMembershipRepository.update).toHaveBeenCalledWith(
      invitedBranchMem,
    );
  });

  it('throws on actor, token, user verification, and invitation state failures', async () => {
    await expect(
      handler.execute(new AcceptMembershipInvitationCommand(' ', 'raw-token')),
    ).rejects.toBeInstanceOf(OrganizationActorRequiredError);

    await expect(
      handler.execute(new AcceptMembershipInvitationCommand('user-1', '  ')),
    ).rejects.toBeInstanceOf(MembershipInvitationNotFoundError);

    userIdentityReader.findById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new AcceptMembershipInvitationCommand('user-1', 'raw-token'),
      ),
    ).rejects.toBeInstanceOf(OrganizationMemberUserNotFoundError);

    userIdentityReader.findById.mockResolvedValueOnce({
      id: 'user-1',
      email: 'invitee@example.com',
      emailVerified: true,
      status: 'SUSPENDED',
    });
    await expect(
      handler.execute(
        new AcceptMembershipInvitationCommand('user-1', 'raw-token'),
      ),
    ).rejects.toBeInstanceOf(OrganizationMemberUserNotActiveError);

    userIdentityReader.findById.mockResolvedValueOnce({
      id: 'user-1',
      email: 'invitee@example.com',
      emailVerified: false,
      status: 'ACTIVE',
    });
    await expect(
      handler.execute(
        new AcceptMembershipInvitationCommand('user-1', 'raw-token'),
      ),
    ).rejects.toBeInstanceOf(UserEmailNotVerifiedError);

    membershipInvitationRepository.findByTokenHash.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new AcceptMembershipInvitationCommand('user-1', 'raw-token'),
      ),
    ).rejects.toBeInstanceOf(MembershipInvitationNotFoundError);
  });

  it('throws on email mismatch, expiration, non-pending status, org/branch state, and blocked existing memberships', async () => {
    userIdentityReader.findById.mockResolvedValueOnce({
      id: 'user-1',
      email: 'different@example.com',
      emailVerified: true,
      status: 'ACTIVE',
    });
    membershipInvitationRepository.findByTokenHash.mockResolvedValueOnce(
      makeInvitation(),
    );
    await expect(
      handler.execute(
        new AcceptMembershipInvitationCommand('user-1', 'raw-token'),
      ),
    ).rejects.toBeInstanceOf(MembershipInvitationEmailMismatchError);

    membershipInvitationRepository.findByTokenHash.mockResolvedValueOnce(
      makeInvitation('ORGANIZATION', 'EXPIRED'),
    );
    await expect(
      handler.execute(
        new AcceptMembershipInvitationCommand('user-1', 'raw-token'),
      ),
    ).rejects.toBeInstanceOf(MembershipInvitationExpiredError);

    membershipInvitationRepository.findByTokenHash.mockResolvedValueOnce(
      makeInvitation('ORGANIZATION', 'ACCEPTED'),
    );
    await expect(
      handler.execute(
        new AcceptMembershipInvitationCommand('user-1', 'raw-token'),
      ),
    ).rejects.toBeInstanceOf(MembershipInvitationNotPendingError);

    membershipInvitationRepository.findByTokenHash.mockResolvedValueOnce(
      makeInvitation(
        'ORGANIZATION',
        'PENDING',
        new Date(Date.now() - 10_000),
      ),
    );
    await expect(
      handler.execute(
        new AcceptMembershipInvitationCommand('user-1', 'raw-token'),
      ),
    ).rejects.toBeInstanceOf(MembershipInvitationExpiredError);

    membershipInvitationRepository.findByTokenHash.mockImplementation(
      async () => makeInvitation(MEMBERSHIP_INVITATION_SCOPE.BRANCH),
    );

    organizationLookup.findStatusById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new AcceptMembershipInvitationCommand('user-1', 'raw-token'),
      ),
    ).rejects.toBeInstanceOf(OrganizationNotFoundError);

    organizationLookup.findStatusById.mockResolvedValueOnce(
      ORGANIZATION_STATUS.SUSPENDED,
    );
    await expect(
      handler.execute(
        new AcceptMembershipInvitationCommand('user-1', 'raw-token'),
      ),
    ).rejects.toBeInstanceOf(OrganizationSuspendedError);

    branchRepository.findById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new AcceptMembershipInvitationCommand('user-1', 'raw-token'),
      ),
    ).rejects.toBeInstanceOf(BranchNotFoundError);

    branchRepository.findById.mockResolvedValueOnce(
      makeBranch(BRANCH_STATUS.INACTIVE),
    );
    await expect(
      handler.execute(
        new AcceptMembershipInvitationCommand('user-1', 'raw-token'),
      ),
    ).rejects.toBeInstanceOf(BranchInactiveError);

    organizationMembershipRepository.findByOrganizationAndUser.mockResolvedValueOnce(
      OrganizationMembership.reconstitute({
        id: 'om-sus',
        organizationId: 'org-1',
        userId: 'user-1',
        status: MEMBERSHIP_STATUS.SUSPENDED,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    );
    await expect(
      handler.execute(
        new AcceptMembershipInvitationCommand('user-1', 'raw-token'),
      ),
    ).rejects.toBeInstanceOf(OrganizationMembershipNotActiveError);

    organizationMembershipRepository.findByOrganizationAndUser.mockResolvedValueOnce(
      OrganizationMembership.reconstitute({
        id: 'om-act',
        organizationId: 'org-1',
        userId: 'user-1',
        status: MEMBERSHIP_STATUS.ACTIVE,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    );
    branchMembershipRepository.findByBranchAndOrganizationMembership.mockResolvedValueOnce(
      BranchMembership.reconstitute({
        id: 'bm-rem',
        organizationId: 'org-1',
        branchId: 'branch-1',
        organizationMembershipId: 'om-act',
        status: MEMBERSHIP_STATUS.REMOVED,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    );
    await expect(
      handler.execute(
        new AcceptMembershipInvitationCommand('user-1', 'raw-token'),
      ),
    ).rejects.toBeInstanceOf(BranchMembershipInvalidTransitionError);
  });
});
