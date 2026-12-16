import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PaginationProvider } from '../../../../../shared/application/pagination/pagination.provider.js';
import { ORGANIZATION_STATUS } from '../../../contracts/lifecycle-status.contract.js';
import { MEMBERSHIP_INVITATION_SCOPE } from '../../../domain/types/membership-invitation-scope.js';
import { MEMBERSHIP_INVITATION_STATUS } from '../../../domain/types/membership-invitation-status.js';
import { MembershipInvitationReadForbiddenError } from '../../errors/membership-invitation-read-forbidden.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import type { MembershipInvitationAuthorizationPort } from '../../ports/membership-invitation-authorization.port.js';
import type { MembershipInvitationReadPort } from '../../ports/membership-invitation-read.port.js';
import type { OrganizationLookupPort } from '../../ports/organization-lookup.port.js';
import { GetMembershipInvitationsHandler } from './get-membership-invitations.handler.js';
import { GetMembershipInvitationsQuery } from './get-membership-invitations.query.js';

describe('GetMembershipInvitationsHandler', () => {
  const invitationReadPort = {
    findPage: vi.fn(),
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

  let handler: GetMembershipInvitationsHandler;

  beforeEach(() => {
    vi.clearAllMocks();
    organizationLookup.findStatusById.mockResolvedValue(
      ORGANIZATION_STATUS.ACTIVE,
    );
    invitationAuthorization.canReadMembershipInvitations.mockResolvedValue(
      true,
    );
    invitationReadPort.findPage.mockResolvedValue({
      items: [],
      totalItems: 0,
    });

    handler = new GetMembershipInvitationsHandler(
      invitationReadPort as unknown as MembershipInvitationReadPort,
      organizationLookup as unknown as OrganizationLookupPort,
      invitationAuthorization as unknown as MembershipInvitationAuthorizationPort,
      new PaginationProvider(),
    );
  });

  it('returns paginated invitations without branch filter at org level', async () => {
    const result = await handler.execute(
      new GetMembershipInvitationsQuery({
        actorUserId: 'actor-1',
        organizationId: 'org-1',
        scope: MEMBERSHIP_INVITATION_SCOPE.ORGANIZATION,
        status: MEMBERSHIP_INVITATION_STATUS.PENDING,
        page: 1,
        pageSize: 10,
      }),
    );

    expect(
      invitationAuthorization.canReadMembershipInvitations,
    ).toHaveBeenCalledWith({
      actorUserId: 'actor-1',
      organizationId: 'org-1',
    });
    expect(invitationReadPort.findPage).toHaveBeenCalledWith({
      organizationId: 'org-1',
      scope: MEMBERSHIP_INVITATION_SCOPE.ORGANIZATION,
      status: MEMBERSHIP_INVITATION_STATUS.PENDING,
      offset: 0,
      limit: 10,
    });
    expect(result.pagination.totalItems).toBe(0);
  });

  it('passes branchId to authorization and read port when filtering by branch', async () => {
    await handler.execute(
      new GetMembershipInvitationsQuery({
        actorUserId: 'actor-1',
        organizationId: 'org-1',
        branchId: '  branch-1  ',
      }),
    );

    expect(
      invitationAuthorization.canReadMembershipInvitations,
    ).toHaveBeenCalledWith({
      actorUserId: 'actor-1',
      organizationId: 'org-1',
      branchId: 'branch-1',
    });
    expect(invitationReadPort.findPage).toHaveBeenCalledWith({
      organizationId: 'org-1',
      branchId: 'branch-1',
      offset: 0,
      limit: 20,
    });
  });

  it('throws on missing actor, missing org, and forbidden read', async () => {
    await expect(
      handler.execute(
        new GetMembershipInvitationsQuery({
          actorUserId: ' ',
          organizationId: 'org-1',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationActorRequiredError);

    organizationLookup.findStatusById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new GetMembershipInvitationsQuery({
          actorUserId: 'actor-1',
          organizationId: 'org-1',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationNotFoundError);

    invitationAuthorization.canReadMembershipInvitations.mockResolvedValueOnce(
      false,
    );
    await expect(
      handler.execute(
        new GetMembershipInvitationsQuery({
          actorUserId: 'actor-1',
          organizationId: 'org-1',
        }),
      ),
    ).rejects.toBeInstanceOf(MembershipInvitationReadForbiddenError);
  });
});
