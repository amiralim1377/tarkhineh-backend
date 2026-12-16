import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ORGANIZATION_STATUS } from '../../../contracts/lifecycle-status.contract.js';
import { WEEK_DAY } from '../../../domain/types/week-day.js';
import { BranchNotFoundError } from '../../errors/branch-not-found.error.js';
import { BranchReadForbiddenError } from '../../errors/branch-read-forbidden.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import type { BranchReadAuthorizationPort } from '../../ports/branch-read-authorization.port.js';
import type { BranchWorkingHoursPort } from '../../ports/branch-working-hours.port.js';
import type { OrganizationLookupPort } from '../../ports/organization-lookup.port.js';
import { GetBranchWorkingHoursHandler } from './get-branch-working-hours.handler.js';
import { GetBranchWorkingHoursQuery } from './get-branch-working-hours.query.js';

describe('GetBranchWorkingHoursHandler', () => {
  const branchWorkingHoursPort = {
    replaceSchedule: vi.fn(),
    findByBranchId: vi.fn(),
  };

  const organizationLookup = {
    findStatusById: vi.fn(),
    findSummaryById: vi.fn(),
  };

  const branchReadAuthorization = {
    canReadBranches: vi.fn(),
    canReadBranch: vi.fn(),
  };

  let handler: GetBranchWorkingHoursHandler;

  const sampleHours = {
    branchId: 'branch-1',
    days: [
      {
        dayOfWeek: WEEK_DAY.SATURDAY,
        isClosed: false,
        periods: [{ startMinute: 540, endMinute: 1320, endsNextDay: false }],
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    organizationLookup.findStatusById.mockResolvedValue(
      ORGANIZATION_STATUS.ACTIVE,
    );
    branchReadAuthorization.canReadBranch.mockResolvedValue(true);
    branchWorkingHoursPort.findByBranchId.mockResolvedValue(sampleHours);

    handler = new GetBranchWorkingHoursHandler(
      branchWorkingHoursPort as unknown as BranchWorkingHoursPort,
      organizationLookup as unknown as OrganizationLookupPort,
      branchReadAuthorization as unknown as BranchReadAuthorizationPort,
    );
  });

  it('returns branch working hours read model for an authorized actor', async () => {
    const result = await handler.execute(
      new GetBranchWorkingHoursQuery({
        actorUserId: 'actor-1',
        organizationId: 'org-1',
        branchId: 'branch-1',
      }),
    );

    expect(result).toEqual(sampleHours);
  });

  it('throws on missing actor, missing org, forbidden, and missing branch', async () => {
    await expect(
      handler.execute(
        new GetBranchWorkingHoursQuery({
          actorUserId: ' ',
          organizationId: 'org-1',
          branchId: 'branch-1',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationActorRequiredError);

    organizationLookup.findStatusById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new GetBranchWorkingHoursQuery({
          actorUserId: 'actor-1',
          organizationId: 'org-1',
          branchId: 'branch-1',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationNotFoundError);

    branchReadAuthorization.canReadBranch.mockResolvedValueOnce(false);
    await expect(
      handler.execute(
        new GetBranchWorkingHoursQuery({
          actorUserId: 'actor-1',
          organizationId: 'org-1',
          branchId: 'branch-1',
        }),
      ),
    ).rejects.toBeInstanceOf(BranchReadForbiddenError);

    branchWorkingHoursPort.findByBranchId.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new GetBranchWorkingHoursQuery({
          actorUserId: 'actor-1',
          organizationId: 'org-1',
          branchId: 'branch-1',
        }),
      ),
    ).rejects.toBeInstanceOf(BranchNotFoundError);
  });
});
