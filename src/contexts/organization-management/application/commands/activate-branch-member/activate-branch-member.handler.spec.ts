import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BRANCH_STATUS,
  MEMBERSHIP_STATUS,
  ORGANIZATION_STATUS,
} from '../../../contracts/lifecycle-status.contract.js';
import { Branch } from '../../../domain/entities/branch.js';
import { BranchMembership } from '../../../domain/entities/branch-membership.js';
import { OrganizationMembership } from '../../../domain/entities/organization-membership.js';
import { BranchInactiveError } from '../../errors/branch-inactive.error.js';
import { BranchMemberUpdateForbiddenError } from '../../errors/branch-member-update-forbidden.error.js';
import { BranchMembershipInvalidTransitionError } from '../../errors/branch-membership-invalid-transition.error.js';
import { BranchMembershipNotFoundError } from '../../errors/branch-membership-not-found.error.js';
import { BranchNotFoundError } from '../../errors/branch-not-found.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationMembershipNotActiveError } from '../../errors/organization-membership-not-active.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import { OrganizationSuspendedError } from '../../errors/organization-suspended.error.js';
import type { BranchMemberManagementAuthorizationPort } from '../../ports/branch-member-management-authorization.port.js';
import type { BranchMembershipPort } from '../../ports/branch-membership.port.js';
import type { BranchRepository } from '../../ports/branch-repository.port.js';
import type { OrganizationLookupPort } from '../../ports/organization-lookup.port.js';
import type { OrganizationMembershipPort } from '../../ports/organization-membership.port.js';
import { ActivateBranchMemberCommand } from './activate-branch-member.command.js';
import { ActivateBranchMemberHandler } from './activate-branch-member.handler.js';

describe('ActivateBranchMemberHandler', () => {
  const branchMembershipRepository = {
    save: vi.fn(),
    update: vi.fn(),
    findById: vi.fn(),
    findByBranchAndOrganizationMembership: vi.fn(),
  };

  const organizationMembershipRepository = {
    save: vi.fn(),
    update: vi.fn(),
    findById: vi.fn(),
    findByOrganizationAndUser: vi.fn(),
  };

  const branchRepository = {
    save: vi.fn(),
    update: vi.fn(),
    findById: vi.fn(),
    existsBySlug: vi.fn(),
  };

  const organizationLookup = {
    findStatusById: vi.fn(),
    findSummaryById: vi.fn(),
  };

  const branchMemberManagementAuthorization = {
    canManageBranchMemberStatus: vi.fn(),
    canRemoveBranchMember: vi.fn(),
  };

  let handler: ActivateBranchMemberHandler;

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

  function makeBranchMembership(
    status: 'ACTIVE' | 'SUSPENDED' | 'REMOVED',
    branchId = 'branch-1',
  ) {
    return BranchMembership.reconstitute({
      id: 'bm-1',
      organizationId: 'org-1',
      branchId,
      organizationMembershipId: 'om-1',
      status,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
  }

  function makeOrgMembership(status: 'ACTIVE' | 'SUSPENDED' = 'ACTIVE') {
    return OrganizationMembership.reconstitute({
      id: 'om-1',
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
    branchRepository.findById.mockResolvedValue(makeBranch());
    branchMemberManagementAuthorization.canManageBranchMemberStatus.mockResolvedValue(
      true,
    );
    organizationMembershipRepository.findById.mockResolvedValue(
      makeOrgMembership('ACTIVE'),
    );
    branchMembershipRepository.update.mockResolvedValue(undefined);

    handler = new ActivateBranchMemberHandler(
      branchMembershipRepository as unknown as BranchMembershipPort,
      organizationMembershipRepository as unknown as OrganizationMembershipPort,
      branchRepository as unknown as BranchRepository,
      organizationLookup as unknown as OrganizationLookupPort,
      branchMemberManagementAuthorization as unknown as BranchMemberManagementAuthorizationPort,
    );
  });

  it('activates a suspended branch member when parent organization membership is active', async () => {
    const bm = makeBranchMembership(MEMBERSHIP_STATUS.SUSPENDED);
    branchMembershipRepository.findById.mockResolvedValue(bm);

    const result = await handler.execute(
      new ActivateBranchMemberCommand('actor-1', 'org-1', 'branch-1', 'bm-1'),
    );

    expect(result).toEqual({ branchMembershipId: 'bm-1' });
    expect(bm.isActive()).toBe(true);
    expect(branchMembershipRepository.update).toHaveBeenCalledWith(bm);
  });

  it('throws OrganizationMembershipNotActiveError if parent org membership is suspended', async () => {
    branchMembershipRepository.findById.mockResolvedValue(
      makeBranchMembership(MEMBERSHIP_STATUS.SUSPENDED),
    );
    organizationMembershipRepository.findById.mockResolvedValue(
      makeOrgMembership(MEMBERSHIP_STATUS.SUSPENDED),
    );

    await expect(
      handler.execute(
        new ActivateBranchMemberCommand('actor-1', 'org-1', 'branch-1', 'bm-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationMembershipNotActiveError);
  });

  it('throws BranchMembershipInvalidTransitionError for removed branch membership', async () => {
    branchMembershipRepository.findById.mockResolvedValue(
      makeBranchMembership(MEMBERSHIP_STATUS.REMOVED),
    );

    await expect(
      handler.execute(
        new ActivateBranchMemberCommand('actor-1', 'org-1', 'branch-1', 'bm-1'),
      ),
    ).rejects.toBeInstanceOf(BranchMembershipInvalidTransitionError);
  });

  it('throws BranchMembershipNotFoundError when branch membership belongs to another branch', async () => {
    branchMembershipRepository.findById.mockResolvedValue(
      makeBranchMembership(MEMBERSHIP_STATUS.SUSPENDED, 'other-branch'),
    );

    await expect(
      handler.execute(
        new ActivateBranchMemberCommand('actor-1', 'org-1', 'branch-1', 'bm-1'),
      ),
    ).rejects.toBeInstanceOf(BranchMembershipNotFoundError);
  });

  it('enforces actor, org, branch, and authorization preconditions', async () => {
    await expect(
      handler.execute(
        new ActivateBranchMemberCommand(' ', 'org-1', 'branch-1', 'bm-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationActorRequiredError);

    organizationLookup.findStatusById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new ActivateBranchMemberCommand('actor-1', 'org-1', 'branch-1', 'bm-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationNotFoundError);

    organizationLookup.findStatusById.mockResolvedValueOnce(
      ORGANIZATION_STATUS.SUSPENDED,
    );
    await expect(
      handler.execute(
        new ActivateBranchMemberCommand('actor-1', 'org-1', 'branch-1', 'bm-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationSuspendedError);

    branchRepository.findById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new ActivateBranchMemberCommand('actor-1', 'org-1', 'branch-1', 'bm-1'),
      ),
    ).rejects.toBeInstanceOf(BranchNotFoundError);

    branchRepository.findById.mockResolvedValueOnce(
      makeBranch(BRANCH_STATUS.INACTIVE),
    );
    await expect(
      handler.execute(
        new ActivateBranchMemberCommand('actor-1', 'org-1', 'branch-1', 'bm-1'),
      ),
    ).rejects.toBeInstanceOf(BranchInactiveError);

    branchMemberManagementAuthorization.canManageBranchMemberStatus.mockResolvedValueOnce(
      false,
    );
    await expect(
      handler.execute(
        new ActivateBranchMemberCommand('actor-1', 'org-1', 'branch-1', 'bm-1'),
      ),
    ).rejects.toBeInstanceOf(BranchMemberUpdateForbiddenError);
  });
});
