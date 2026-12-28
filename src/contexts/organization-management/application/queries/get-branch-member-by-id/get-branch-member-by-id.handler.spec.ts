import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BRANCH_STATUS,
  MEMBERSHIP_STATUS,
  ORGANIZATION_STATUS,
} from '../../../contracts/lifecycle-status.contract.js';
import { Branch } from '../../../domain/entities/branch.js';
import { BranchMembersReadForbiddenError } from '../../errors/branch-members-read-forbidden.error.js';
import { BranchMembershipNotFoundError } from '../../errors/branch-membership-not-found.error.js';
import { BranchNotFoundError } from '../../errors/branch-not-found.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import type { BranchMemberManagementAuthorizationPort } from '../../ports/branch-member-management-authorization.port.js';
import type { BranchMembershipReadPort } from '../../ports/branch-membership-read.port.js';
import type { BranchRepository } from '../../ports/branch-repository.port.js';
import type { OrganizationLookupPort } from '../../ports/organization-lookup.port.js';
import { GetBranchMemberByIdHandler } from './get-branch-member-by-id.handler.js';
import { GetBranchMemberByIdQuery } from './get-branch-member-by-id.query.js';

describe('GetBranchMemberByIdHandler', () => {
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

  let handler: GetBranchMemberByIdHandler;

  const sampleMember = {
    id: 'bm-1',
    organizationId: 'org-1',
    branchId: 'branch-1',
    organizationMembershipId: 'om-1',
    userId: 'user-1',
    status: MEMBERSHIP_STATUS.ACTIVE,
    user: {
      id: 'user-1',
      email: 'user@example.com',
      phone: null,
      fullName: 'Ali',
      status: 'ACTIVE',
    },
    createdAt: new Date(),
    updatedAt: new Date(),
  };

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
    branchMembershipReadPort.findById.mockResolvedValue(sampleMember);

    handler = new GetBranchMemberByIdHandler(
      branchMembershipReadPort as unknown as BranchMembershipReadPort,
      branchRepository as unknown as BranchRepository,
      organizationLookup as unknown as OrganizationLookupPort,
      branchMemberManagementAuthorization as unknown as BranchMemberManagementAuthorizationPort,
    );
  });

  it('returns branch member read model when authorized', async () => {
    const result = await handler.execute(
      new GetBranchMemberByIdQuery({
        actorUserId: 'actor-1',
        organizationId: 'org-1',
        branchId: 'branch-1',
        membershipId: 'bm-1',
      }),
    );

    expect(result).toEqual(sampleMember);
  });

  it('throws on missing actor, missing org, forbidden, missing branch, and missing membership', async () => {
    await expect(
      handler.execute(
        new GetBranchMemberByIdQuery({
          actorUserId: ' ',
          organizationId: 'org-1',
          branchId: 'branch-1',
          membershipId: 'bm-1',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationActorRequiredError);

    organizationLookup.findStatusById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new GetBranchMemberByIdQuery({
          actorUserId: 'actor-1',
          organizationId: 'org-1',
          branchId: 'branch-1',
          membershipId: 'bm-1',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationNotFoundError);

    branchMemberManagementAuthorization.canReadBranchMembers.mockResolvedValueOnce(
      false,
    );
    await expect(
      handler.execute(
        new GetBranchMemberByIdQuery({
          actorUserId: 'actor-1',
          organizationId: 'org-1',
          branchId: 'branch-1',
          membershipId: 'bm-1',
        }),
      ),
    ).rejects.toBeInstanceOf(BranchMembersReadForbiddenError);

    branchRepository.findById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new GetBranchMemberByIdQuery({
          actorUserId: 'actor-1',
          organizationId: 'org-1',
          branchId: 'branch-1',
          membershipId: 'bm-1',
        }),
      ),
    ).rejects.toBeInstanceOf(BranchNotFoundError);

    branchMembershipReadPort.findById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new GetBranchMemberByIdQuery({
          actorUserId: 'actor-1',
          organizationId: 'org-1',
          branchId: 'branch-1',
          membershipId: 'bm-1',
        }),
      ),
    ).rejects.toBeInstanceOf(BranchMembershipNotFoundError);
  });
});
