import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MEMBERSHIP_STATUS,
  ORGANIZATION_STATUS,
} from '../../../contracts/lifecycle-status.contract.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationMembersReadForbiddenError } from '../../errors/organization-members-read-forbidden.error.js';
import { OrganizationMembershipNotFoundError } from '../../errors/organization-membership-not-found.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import type { OrganizationLookupPort } from '../../ports/organization-lookup.port.js';
import type { OrganizationMemberManagementAuthorizationPort } from '../../ports/organization-member-management-authorization.port.js';
import type { OrganizationMembershipReadPort } from '../../ports/organization-membership-read.port.js';
import { GetOrganizationMemberByIdHandler } from './get-organization-member-by-id.handler.js';
import { GetOrganizationMemberByIdQuery } from './get-organization-member-by-id.query.js';

describe('GetOrganizationMemberByIdHandler', () => {
  const membershipReadPort = {
    findById: vi.fn(),
    findPage: vi.fn(),
  };

  const organizationLookup = {
    findStatusById: vi.fn(),
    findSummaryById: vi.fn(),
  };

  const memberManagementAuthorization = {
    canReadOrganizationMembers: vi.fn(),
    canUpdateOrganizationMember: vi.fn(),
    canRemoveOrganizationMember: vi.fn(),
  };

  let handler: GetOrganizationMemberByIdHandler;

  const sampleMember = {
    id: 'mem-1',
    organizationId: 'org-1',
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
    memberManagementAuthorization.canReadOrganizationMembers.mockResolvedValue(
      true,
    );
    membershipReadPort.findById.mockResolvedValue(sampleMember);

    handler = new GetOrganizationMemberByIdHandler(
      membershipReadPort as unknown as OrganizationMembershipReadPort,
      organizationLookup as unknown as OrganizationLookupPort,
      memberManagementAuthorization as unknown as OrganizationMemberManagementAuthorizationPort,
    );
  });

  it('returns organization member read model when authorized', async () => {
    const result = await handler.execute(
      new GetOrganizationMemberByIdQuery({
        actorUserId: 'actor-1',
        organizationId: 'org-1',
        membershipId: 'mem-1',
      }),
    );

    expect(result).toEqual(sampleMember);
  });

  it('throws on missing actor, missing org, forbidden, and missing membership', async () => {
    await expect(
      handler.execute(
        new GetOrganizationMemberByIdQuery({
          actorUserId: ' ',
          organizationId: 'org-1',
          membershipId: 'mem-1',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationActorRequiredError);

    organizationLookup.findStatusById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new GetOrganizationMemberByIdQuery({
          actorUserId: 'actor-1',
          organizationId: 'org-1',
          membershipId: 'mem-1',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationNotFoundError);

    memberManagementAuthorization.canReadOrganizationMembers.mockResolvedValueOnce(
      false,
    );
    await expect(
      handler.execute(
        new GetOrganizationMemberByIdQuery({
          actorUserId: 'actor-1',
          organizationId: 'org-1',
          membershipId: 'mem-1',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationMembersReadForbiddenError);

    membershipReadPort.findById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new GetOrganizationMemberByIdQuery({
          actorUserId: 'actor-1',
          organizationId: 'org-1',
          membershipId: 'mem-1',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationMembershipNotFoundError);
  });
});
