import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PaginationProvider } from '../../../../../shared/application/pagination/pagination.provider.js';
import { ORGANIZATION_STATUS } from '../../../contracts/lifecycle-status.contract.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import type { OrganizationReadPort } from '../../ports/organization-read.port.js';
import { GetMyOrganizationsHandler } from './get-my-organizations.handler.js';
import { GetMyOrganizationsQuery } from './get-my-organizations.query.js';

describe('GetMyOrganizationsHandler', () => {
  const organizationReadPort = {
    findById: vi.fn(),
    findPageForUser: vi.fn(),
  };

  let handler: GetMyOrganizationsHandler;

  beforeEach(() => {
    vi.clearAllMocks();
    organizationReadPort.findPageForUser.mockResolvedValue({
      items: [
        {
          id: 'org-1',
          name: 'Tarkhineh',
          slug: 'tarkhineh',
          ownerUserId: 'user-1',
          status: ORGANIZATION_STATUS.ACTIVE,
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
          updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        },
      ],
      totalItems: 1,
    });

    handler = new GetMyOrganizationsHandler(
      organizationReadPort as unknown as OrganizationReadPort,
      new PaginationProvider(),
    );
  });

  it('returns paginated organizations for the actor with filters', async () => {
    const result = await handler.execute(
      new GetMyOrganizationsQuery({
        actorUserId: '  user-1  ',
        status: ORGANIZATION_STATUS.ACTIVE,
        search: 'Tarkh',
        page: 2,
        pageSize: 10,
      }),
    );

    expect(organizationReadPort.findPageForUser).toHaveBeenCalledWith({
      userId: 'user-1',
      status: ORGANIZATION_STATUS.ACTIVE,
      search: 'Tarkh',
      offset: 10,
      limit: 10,
    });
    expect(result.items).toHaveLength(1);
    expect(result.pagination.totalItems).toBe(1);
    expect(result.pagination.page).toBe(2);
    expect(result.pagination.pageSize).toBe(10);
  });

  it('throws OrganizationActorRequiredError when actorUserId is blank', async () => {
    await expect(
      handler.execute(
        new GetMyOrganizationsQuery({
          actorUserId: '   ',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationActorRequiredError);

    expect(organizationReadPort.findPageForUser).not.toHaveBeenCalled();
  });
});
