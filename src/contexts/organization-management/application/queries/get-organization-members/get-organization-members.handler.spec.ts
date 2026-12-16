import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PaginationProvider } from '../../../../../shared/application/pagination/pagination.provider.js';
import {
  MEMBERSHIP_STATUS,
  ORGANIZATION_STATUS,
} from '../../../contracts/lifecycle-status.contract.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationMembersReadForbiddenError } from '../../errors/organization-members-read-forbidden.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import type { OrganizationLookupPort } from '../../ports/organization-lookup.port.js';
import type { OrganizationMemberManagementAuthorizationPort } from '../../ports/organization-member-management-authorization.port.js';
import type { OrganizationMembershipReadPort } from '../../ports/organization-membership-read.port.js';
import { GetOrganizationMembersHandler } from './get-organization-members.handler.js';
import { GetOrganizationMembersQuery } from './get-organization-members.query.js';

describe('GetOrganizationMembersHandler', () => {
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

  let handler: GetOrganizationMembersHandler;

  beforeEach(() => {
    vi.clearAllMocks();
    organizationLookup.findStatusById.mockResolvedValue(
      ORGANIZATION_STATUS.ACTIVE,
    );
    memberManagementAuthorization.canReadOrganizationMembers.mockResolvedValue(
      true,
    );
    membershipReadPort.findPage.mockResolvedValue({
      items: [],
      totalItems: 0,
    });

    handler = new GetOrganizationMembersHandler(
      membershipReadPort as unknown as OrganizationMembershipReadPort,
      organizationLookup as unknown as OrganizationLookupPort,
      memberManagementAuthorization as unknown as OrganizationMemberManagementAuthorizationPort,
      new PaginationProvider(),
    );
  });

  it('returns paginated organization members when authorized', async () => {
    const result = await handler.execute(
      new GetOrganizationMembersQuery({
        actorUserId: 'actor-1',
        organizationId: 'org-1',
        status: MEMBERSHIP_STATUS.ACTIVE,
        search: 'ali',
        page: 1,
        pageSize: 15,
      }),
    );

    expect(membershipReadPort.findPage).toHaveBeenCalledWith({
      organizationId: 'org-1',
      status: MEMBERSHIP_STATUS.ACTIVE,
      search: 'ali',
      offset: 0,
      limit: 15,
    });
    expect(result.pagination.totalItems).toBe(0);
  });

  it('throws on missing actor, missing organization, and forbidden read', async () => {
    await expect(
      handler.execute(
        new GetOrganizationMembersQuery({
          actorUserId: ' ',
          organizationId: 'org-1',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationActorRequiredError);

    organizationLookup.findStatusById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new GetOrganizationMembersQuery({
          actorUserId: 'actor-1',
          organizationId: 'org-1',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationNotFoundError);

    memberManagementAuthorization.canReadOrganizationMembers.mockResolvedValueOnce(
      false,
    );
    await expect(
      handler.execute(
        new GetOrganizationMembersQuery({
          actorUserId: 'actor-1',
          organizationId: 'org-1',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationMembersReadForbiddenError);
  });
});
