import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PaginationProvider } from '../../../../../shared/application/pagination/pagination.provider.js';
import {
  BRANCH_STATUS,
  MEMBERSHIP_STATUS,
  ORGANIZATION_STATUS,
} from '../../../contracts/lifecycle-status.contract.js';
import { Branch } from '../../../domain/entities/branch.js';
import { BranchMembersReadForbiddenError } from '../../errors/branch-members-read-forbidden.error.js';
import { BranchNotFoundError } from '../../errors/branch-not-found.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import type { BranchMemberManagementAuthorizationPort } from '../../ports/branch-member-management-authorization.port.js';
import type { BranchMembershipReadPort } from '../../ports/branch-membership-read.port.js';
import type { BranchRepository } from '../../ports/branch-repository.port.js';
import type { OrganizationLookupPort } from '../../ports/organization-lookup.port.js';
import { GetBranchMembersHandler } from './get-branch-members.handler.js';
import { GetBranchMembersQuery } from './get-branch-members.query.js';

describe('GetBranchMembersHandler', () => {
  const branchMembershipReadPort = {
    findById: vi.fn(),
    findPage: vi.fn(),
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
    canReadBranchMembers: vi.fn(),
    canManageBranchMemberStatus: vi.fn(),
    canRemoveBranchMember: vi.fn(),
  };

  let handler: GetBranchMembersHandler;

  beforeEach(() => {
    vi.clearAllMocks();
    organizationLookup.findStatusById.mockResolvedValue(
      ORGANIZATION_STATUS.ACTIVE,
    );
    branchMemberManagementAuthorization.canReadBranchMembers.mockResolvedValue(
      true,
    );
    branchRepository.findById.mockResolvedValue(
      Branch.reconstitute({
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
      }),
    );
    branchMembershipReadPort.findPage.mockResolvedValue({
      items: [],
      totalItems: 0,
    });

    handler = new GetBranchMembersHandler(
      branchMembershipReadPort as unknown as BranchMembershipReadPort,
      branchRepository as unknown as BranchRepository,
      organizationLookup as unknown as OrganizationLookupPort,
      branchMemberManagementAuthorization as unknown as BranchMemberManagementAuthorizationPort,
      new PaginationProvider(),
    );
  });

  it('returns paginated branch members when authorized', async () => {
    const result = await handler.execute(
      new GetBranchMembersQuery({
        actorUserId: 'actor-1',
        organizationId: 'org-1',
        branchId: 'branch-1',
        status: MEMBERSHIP_STATUS.ACTIVE,
        search: 'ali',
        page: 1,
        pageSize: 10,
      }),
    );

    expect(branchMembershipReadPort.findPage).toHaveBeenCalledWith({
      organizationId: 'org-1',
      branchId: 'branch-1',
      status: MEMBERSHIP_STATUS.ACTIVE,
      search: 'ali',
      offset: 0,
      limit: 10,
    });
    expect(result.pagination.totalItems).toBe(0);
  });

  it('throws on missing actor, missing org, forbidden, and missing branch', async () => {
    await expect(
      handler.execute(
        new GetBranchMembersQuery({
          actorUserId: ' ',
          organizationId: 'org-1',
          branchId: 'branch-1',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationActorRequiredError);

    organizationLookup.findStatusById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new GetBranchMembersQuery({
          actorUserId: 'actor-1',
          organizationId: 'org-1',
          branchId: 'branch-1',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationNotFoundError);

    branchMemberManagementAuthorization.canReadBranchMembers.mockResolvedValueOnce(
      false,
    );
    await expect(
      handler.execute(
        new GetBranchMembersQuery({
          actorUserId: 'actor-1',
          organizationId: 'org-1',
          branchId: 'branch-1',
        }),
      ),
    ).rejects.toBeInstanceOf(BranchMembersReadForbiddenError);

    branchRepository.findById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new GetBranchMembersQuery({
          actorUserId: 'actor-1',
          organizationId: 'org-1',
          branchId: 'branch-1',
        }),
      ),
    ).rejects.toBeInstanceOf(BranchNotFoundError);
  });
});
