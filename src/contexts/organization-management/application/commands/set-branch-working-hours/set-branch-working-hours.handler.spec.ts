import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BRANCH_STATUS,
  ORGANIZATION_STATUS,
} from '../../../contracts/lifecycle-status.contract.js';
import { Branch } from '../../../domain/entities/branch.js';
import { InvalidBranchDataError } from '../../../domain/errors/invalid-branch-data.error.js';
import { WEEK_DAY } from '../../../domain/types/week-day.js';
import { BranchWorkingSchedule } from '../../../domain/value-objects/branch-working-schedule.vo.js';
import { BranchNotFoundError } from '../../errors/branch-not-found.error.js';
import { BranchUpdateForbiddenError } from '../../errors/branch-update-forbidden.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import { OrganizationSuspendedError } from '../../errors/organization-suspended.error.js';
import type { BranchUpdateAuthorizationPort } from '../../ports/branch-update-authorization.port.js';
import type { BranchWorkingHoursPort } from '../../ports/branch-working-hours.port.js';
import type { BranchRepository } from '../../ports/branch-repository.port.js';
import type { OrganizationLookupPort } from '../../ports/organization-lookup.port.js';
import { SetBranchWorkingHoursCommand } from './set-branch-working-hours.command.js';
import { SetBranchWorkingHoursHandler } from './set-branch-working-hours.handler.js';

describe('SetBranchWorkingHoursHandler', () => {
  const branchRepository = {
    save: vi.fn(),
    update: vi.fn(),
    findById: vi.fn(),
    existsBySlug: vi.fn(),
  };

  const branchWorkingHours = {
    replaceSchedule: vi.fn(),
    findByBranchId: vi.fn(),
  };

  const organizationLookup = {
    findStatusById: vi.fn(),
    findSummaryById: vi.fn(),
  };

  const branchUpdateAuthorization = {
    canUpdateBranch: vi.fn(),
  };

  let handler: SetBranchWorkingHoursHandler;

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

  const validDays = [
    {
      dayOfWeek: WEEK_DAY.SATURDAY,
      isClosed: false,
      periods: [{ startMinute: 540, endMinute: 1320, endsNextDay: false }],
    },
    {
      dayOfWeek: WEEK_DAY.FRIDAY,
      isClosed: true,
      periods: [],
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    organizationLookup.findStatusById.mockResolvedValue(
      ORGANIZATION_STATUS.ACTIVE,
    );
    branchRepository.findById.mockResolvedValue(makeBranch());
    branchUpdateAuthorization.canUpdateBranch.mockResolvedValue(true);
    branchWorkingHours.replaceSchedule.mockResolvedValue(undefined);

    handler = new SetBranchWorkingHoursHandler(
      branchRepository as unknown as BranchRepository,
      branchWorkingHours as unknown as BranchWorkingHoursPort,
      organizationLookup as unknown as OrganizationLookupPort,
      branchUpdateAuthorization as unknown as BranchUpdateAuthorizationPort,
    );
  });

  it('builds a BranchWorkingSchedule and replaces working hours for the branch', async () => {
    const result = await handler.execute(
      new SetBranchWorkingHoursCommand('actor-1', 'org-1', 'branch-1', {
        days: validDays,
      }),
    );

    expect(result).toEqual({ branchId: 'branch-1' });
    expect(branchWorkingHours.replaceSchedule).toHaveBeenCalledTimes(1);
    const [orgId, branchId, schedule] =
      branchWorkingHours.replaceSchedule.mock.calls[0]!;
    expect(orgId).toBe('org-1');
    expect(branchId).toBe('branch-1');
    expect(schedule).toBeInstanceOf(BranchWorkingSchedule);
  });

  it('throws OrganizationActorRequiredError when actorUserId is blank', async () => {
    await expect(
      handler.execute(
        new SetBranchWorkingHoursCommand(' ', 'org-1', 'branch-1', {
          days: validDays,
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationActorRequiredError);
  });

  it('throws OrganizationNotFoundError when organization does not exist', async () => {
    organizationLookup.findStatusById.mockResolvedValue(null);

    await expect(
      handler.execute(
        new SetBranchWorkingHoursCommand('actor-1', 'org-1', 'branch-1', {
          days: validDays,
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationNotFoundError);
  });

  it('throws OrganizationSuspendedError when organization is suspended', async () => {
    organizationLookup.findStatusById.mockResolvedValue(
      ORGANIZATION_STATUS.SUSPENDED,
    );

    await expect(
      handler.execute(
        new SetBranchWorkingHoursCommand('actor-1', 'org-1', 'branch-1', {
          days: validDays,
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationSuspendedError);
  });

  it('throws BranchNotFoundError when branch does not exist', async () => {
    branchRepository.findById.mockResolvedValue(null);

    await expect(
      handler.execute(
        new SetBranchWorkingHoursCommand('actor-1', 'org-1', 'branch-1', {
          days: validDays,
        }),
      ),
    ).rejects.toBeInstanceOf(BranchNotFoundError);
  });

  it('throws BranchUpdateForbiddenError when authorization denies', async () => {
    branchUpdateAuthorization.canUpdateBranch.mockResolvedValue(false);

    await expect(
      handler.execute(
        new SetBranchWorkingHoursCommand('actor-1', 'org-1', 'branch-1', {
          days: validDays,
        }),
      ),
    ).rejects.toBeInstanceOf(BranchUpdateForbiddenError);
    expect(branchWorkingHours.replaceSchedule).not.toHaveBeenCalled();
  });

  it('throws InvalidBranchDataError and skips persistence when schedule violates domain invariants', async () => {
    await expect(
      handler.execute(
        new SetBranchWorkingHoursCommand('actor-1', 'org-1', 'branch-1', {
          days: [
            {
              dayOfWeek: WEEK_DAY.SATURDAY,
              isClosed: false,
              periods: [
                { startMinute: 600, endMinute: 700, endsNextDay: false },
                { startMinute: 650, endMinute: 800, endsNextDay: false },
              ],
            },
          ],
        }),
      ),
    ).rejects.toBeInstanceOf(InvalidBranchDataError);

    expect(branchWorkingHours.replaceSchedule).not.toHaveBeenCalled();
  });
});
