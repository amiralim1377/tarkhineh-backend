import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BRANCH_STATUS,
  ORGANIZATION_STATUS,
} from '../../../contracts/lifecycle-status.contract.js';
import { Branch } from '../../../domain/entities/branch.js';
import { BranchNotFoundError } from '../../errors/branch-not-found.error.js';
import { BranchStatusUpdateForbiddenError } from '../../errors/branch-status-update-forbidden.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import { OrganizationSuspendedError } from '../../errors/organization-suspended.error.js';
import type { BranchStatusAuthorizationPort } from '../../ports/branch-status-authorization.port.js';
import type { BranchRepository } from '../../ports/branch-repository.port.js';
import type { OrganizationLookupPort } from '../../ports/organization-lookup.port.js';
import { DeactivateBranchCommand } from './deactivate-branch.command.js';
import { DeactivateBranchHandler } from './deactivate-branch.handler.js';

describe('DeactivateBranchHandler', () => {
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

  const branchStatusAuthorization = {
    canManageBranchStatus: vi.fn(),
  };

  let handler: DeactivateBranchHandler;

  function makeBranch(status: 'ACTIVE' | 'INACTIVE') {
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
    branchStatusAuthorization.canManageBranchStatus.mockResolvedValue(true);
    branchRepository.update.mockResolvedValue(undefined);
    handler = new DeactivateBranchHandler(
      branchRepository as unknown as BranchRepository,
      organizationLookup as unknown as OrganizationLookupPort,
      branchStatusAuthorization as unknown as BranchStatusAuthorizationPort,
    );
  });

  it('deactivates an active branch and persists update', async () => {
    const branch = makeBranch(BRANCH_STATUS.ACTIVE);
    branchRepository.findById.mockResolvedValue(branch);

    const result = await handler.execute(
      new DeactivateBranchCommand('actor-1', 'org-1', 'branch-1'),
    );

    expect(result).toEqual({ branchId: 'branch-1' });
    expect(branch.status).toBe(BRANCH_STATUS.INACTIVE);
    expect(branchRepository.update).toHaveBeenCalledWith(branch);
  });

  it('is idempotent when branch is already inactive', async () => {
    branchRepository.findById.mockResolvedValue(
      makeBranch(BRANCH_STATUS.INACTIVE),
    );

    const result = await handler.execute(
      new DeactivateBranchCommand('actor-1', 'org-1', 'branch-1'),
    );

    expect(result).toEqual({ branchId: 'branch-1' });
    expect(branchRepository.update).not.toHaveBeenCalled();
  });

  it('throws OrganizationActorRequiredError when actorUserId is blank', async () => {
    await expect(
      handler.execute(new DeactivateBranchCommand(' ', 'org-1', 'branch-1')),
    ).rejects.toBeInstanceOf(OrganizationActorRequiredError);
  });

  it('throws OrganizationNotFoundError when organization does not exist', async () => {
    organizationLookup.findStatusById.mockResolvedValue(null);

    await expect(
      handler.execute(
        new DeactivateBranchCommand('actor-1', 'org-1', 'branch-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationNotFoundError);
  });

  it('throws OrganizationSuspendedError when organization is suspended', async () => {
    organizationLookup.findStatusById.mockResolvedValue(
      ORGANIZATION_STATUS.SUSPENDED,
    );

    await expect(
      handler.execute(
        new DeactivateBranchCommand('actor-1', 'org-1', 'branch-1'),
      ),
    ).rejects.toBeInstanceOf(OrganizationSuspendedError);
  });

  it('throws BranchStatusUpdateForbiddenError when authorization denies', async () => {
    branchStatusAuthorization.canManageBranchStatus.mockResolvedValue(false);

    await expect(
      handler.execute(
        new DeactivateBranchCommand('actor-1', 'org-1', 'branch-1'),
      ),
    ).rejects.toBeInstanceOf(BranchStatusUpdateForbiddenError);
  });

  it('throws BranchNotFoundError when branch does not exist', async () => {
    branchRepository.findById.mockResolvedValue(null);

    await expect(
      handler.execute(
        new DeactivateBranchCommand('actor-1', 'org-1', 'branch-1'),
      ),
    ).rejects.toBeInstanceOf(BranchNotFoundError);
  });
});
