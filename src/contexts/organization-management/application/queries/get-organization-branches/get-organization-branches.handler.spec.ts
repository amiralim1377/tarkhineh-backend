import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PaginationProvider } from '../../../../../shared/application/pagination/pagination.provider.js';
import {
  BRANCH_STATUS,
  ORGANIZATION_STATUS,
} from '../../../contracts/lifecycle-status.contract.js';
import { BranchReadForbiddenError } from '../../errors/branch-read-forbidden.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import type { BranchReadAuthorizationPort } from '../../ports/branch-read-authorization.port.js';
import type { BranchReadPort } from '../../ports/branch-read.port.js';
import type { OrganizationLookupPort } from '../../ports/organization-lookup.port.js';
import { GetOrganizationBranchesHandler } from './get-organization-branches.handler.js';
import { GetOrganizationBranchesQuery } from './get-organization-branches.query.js';

describe('GetOrganizationBranchesHandler', () => {
  const branchReadPort = {
    findById: vi.fn(),
    findPage: vi.fn(),
  };

  const organizationLookup = {
    findStatusById: vi.fn(),
    findSummaryById: vi.fn(),
  };

  const branchReadAuthorization = {
    canReadBranches: vi.fn(),
    canReadBranch: vi.fn(),
  };

  let handler: GetOrganizationBranchesHandler;

  beforeEach(() => {
    vi.clearAllMocks();
    organizationLookup.findStatusById.mockResolvedValue(
      ORGANIZATION_STATUS.ACTIVE,
    );
    branchReadAuthorization.canReadBranches.mockResolvedValue(true);
    branchReadPort.findPage.mockResolvedValue({
      items: [],
      totalItems: 0,
    });

    handler = new GetOrganizationBranchesHandler(
      branchReadPort as unknown as BranchReadPort,
      organizationLookup as unknown as OrganizationLookupPort,
      branchReadAuthorization as unknown as BranchReadAuthorizationPort,
      new PaginationProvider(),
    );
  });

  it('returns paginated branches when authorized', async () => {
    const result = await handler.execute(
      new GetOrganizationBranchesQuery({
        actorUserId: 'actor-1',
        organizationId: 'org-1',
        status: BRANCH_STATUS.ACTIVE,
        search: 'Vanak',
        page: 1,
        pageSize: 20,
      }),
    );

    expect(branchReadPort.findPage).toHaveBeenCalledWith({
      organizationId: 'org-1',
      status: BRANCH_STATUS.ACTIVE,
      search: 'Vanak',
      offset: 0,
      limit: 20,
    });
    expect(result.pagination.totalItems).toBe(0);
  });

  it('throws on missing actor, missing organization, and forbidden read', async () => {
    await expect(
      handler.execute(
        new GetOrganizationBranchesQuery({
          actorUserId: ' ',
          organizationId: 'org-1',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationActorRequiredError);

    organizationLookup.findStatusById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new GetOrganizationBranchesQuery({
          actorUserId: 'actor-1',
          organizationId: 'org-1',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationNotFoundError);

    branchReadAuthorization.canReadBranches.mockResolvedValueOnce(false);
    await expect(
      handler.execute(
        new GetOrganizationBranchesQuery({
          actorUserId: 'actor-1',
          organizationId: 'org-1',
        }),
      ),
    ).rejects.toBeInstanceOf(BranchReadForbiddenError);
  });
});
