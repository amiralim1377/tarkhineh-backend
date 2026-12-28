import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BRANCH_STATUS,
  MEMBERSHIP_STATUS,
  ORGANIZATION_STATUS,
} from '../../../contracts/lifecycle-status.contract.js';
import { Branch } from '../../../domain/entities/branch.js';
import { BranchMembership } from '../../../domain/entities/branch-membership.js';
import { BranchMemberRemovalForbiddenError } from '../../errors/branch-member-removal-forbidden.error.js';
import { BranchMembershipNotFoundError } from '../../errors/branch-membership-not-found.error.js';
import { BranchNotFoundError } from '../../errors/branch-not-found.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import { OrganizationSuspendedError } from '../../errors/organization-suspended.error.js';
import type { BranchMemberManagementAuthorizationPort } from '../../ports/branch-member-management-authorization.port.js';
import type { BranchMembershipPort } from '../../ports/branch-membership.port.js';
import type { BranchRepository } from '../../ports/branch-repository.port.js';
import type { OrganizationLookupPort } from '../../ports/organization-lookup.port.js';
import { RemoveBranchMemberCommand } from './remove-branch-member.command.js';
import { RemoveBranchMemberHandler } from './remove-branch-member.handler.js';

describe('RemoveBranchMemberHandler', () => {
  const branchMembershipRepository = {
    save: vi.fn(),
    update: vi.fn(),
    findById: vi.fn(),
    findByBranchAndOrganizationMembership: vi.fn(),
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

  let handler: RemoveBranchMemberHandler;

  function makeBranch() {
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
      status: BRANCH_STATUS.ACTIVE,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
  }

  function makeBranchMembership(
    status: 'ACTIVE' | 'REMOVED',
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

  beforeEach(() => {
    vi.clearAllMocks();
    organizationLookup.findStatusById.mockResolvedValue(
      ORGANIZATION_STATUS.ACTIVE,
    );
    branchRepository.findById.mockResolvedValue(makeBranch());
    branchMemberManagementAuthorization.canRemoveBranchMember.mockResolvedValue(
      true,
    );
    branchMembershipRepository.update.mockResolvedValue(undefined);

    handler = new RemoveBranchMemberHandler(
      branchMembershipRepository as unknown as BranchMembershipPort,
      branchRepository as unknown as BranchRepository,
      organizationLookup as unknown as OrganizationLookupPort,
      branchMemberManagementAuthorization as unknown as BranchMemberManagementAuthorizationPort,
    );
  });

  it('removes a branch member and persists update', async () => {
    const bm = makeBranchMembership(MEMBERSHIP_STATUS.ACTIVE);
    branchMembershipRepository.findById.mockResolvedValue(bm);

    const result = await handler.execute(
      new RemoveBranchMemberCommand('actor-1', 'org-1', 'branch-1', 'bm-1'),
    );

    expect(result).toEqual({ branchMembershipId: 'bm-1' });
    expect(bm.isRemoved()).toBe(true);
    expect(branchMembershipRepository.update).toHaveBeenCalledWith(bm);
  });

  it('is idempotent when branch membership is already removed', async () => {
    branchMembershipRepository.findById.mockResolvedValue(
      makeBranchMembership(MEMBERSHIP_STATUS.REMOVED),
    );

    const result = await handler.execute(
      new RemoveBranchMemberCommand('actor-1', 'org-1', 'branch-1', 'bm-1'),
    );

    expect(result).toEqual({ branchMembershipId: 'bm-1' });
    expect(branchMembershipRepository.update).not.toHaveBeenCalled();
  });

  it('validates preconditions and cross-branch isolation', async () => {
    await expect(
      handler.execute(
        new RemoveBranchMemberCommand(' ', 'org-1', 'branch-1', 'bm-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationActorRequiredError);

    organizationLookup.findStatusById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new RemoveBranchMemberCommand('actor-1', 'org-1', 'branch-1', 'bm-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationNotFoundError);

    organizationLookup.findStatusById.mockResolvedValueOnce(
      ORGANIZATION_STATUS.SUSPENDED,
    );
    await expect(
      handler.execute(
        new RemoveBranchMemberCommand('actor-1', 'org-1', 'branch-1', 'bm-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationSuspendedError);

    branchRepository.findById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new RemoveBranchMemberCommand('actor-1', 'org-1', 'branch-1', 'bm-1'),
      ),
    ).rejects.toBeInstanceOf(BranchNotFoundError);

    branchMemberManagementAuthorization.canRemoveBranchMember.mockResolvedValueOnce(
      false,
    );
    await expect(
      handler.execute(
        new RemoveBranchMemberCommand('actor-1', 'org-1', 'branch-1', 'bm-1'),
      ),
    ).rejects.toBeInstanceOf(BranchMemberRemovalForbiddenError);

    branchMembershipRepository.findById.mockResolvedValueOnce(
      makeBranchMembership(MEMBERSHIP_STATUS.ACTIVE, 'other-branch'),
    );
    await expect(
      handler.execute(
        new RemoveBranchMemberCommand('actor-1', 'org-1', 'branch-1', 'bm-1'),
      ),
    ).rejects.toBeInstanceOf(BranchMembershipNotFoundError);
  });
});
