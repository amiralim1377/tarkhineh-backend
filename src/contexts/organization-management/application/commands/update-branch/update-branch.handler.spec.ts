import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BRANCH_STATUS,
  ORGANIZATION_STATUS,
} from '../../../contracts/lifecycle-status.contract.js';
import { Branch } from '../../../domain/entities/branch.js';
import { BranchNotFoundError } from '../../errors/branch-not-found.error.js';
import { BranchUpdateForbiddenError } from '../../errors/branch-update-forbidden.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import { OrganizationSuspendedError } from '../../errors/organization-suspended.error.js';
import type { BranchUpdateAuthorizationPort } from '../../ports/branch-update-authorization.port.js';
import type { BranchRepository } from '../../ports/branch-repository.port.js';
import type { OrganizationLookupPort } from '../../ports/organization-lookup.port.js';
import { UpdateBranchCommand } from './update-branch.command.js';
import { UpdateBranchHandler } from './update-branch.handler.js';

describe('UpdateBranchHandler', () => {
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

  const branchUpdateAuthorization = {
    canUpdateBranch: vi.fn(),
  };

  let handler: UpdateBranchHandler;

  function makeBranch() {
    return Branch.reconstitute({
      id: 'branch-1',
      organizationId: 'org-1',
      nameFa: 'شعبه ونک',
      nameEn: 'Vanak',
      slug: 'vanak',
      phoneNumber: '+982188888888',
      addressFa: 'تهران، میدان ونک',
      addressEn: 'Vanak Square',
      cityFa: 'تهران',
      cityEn: 'Tehran',
      postalCode: '1998765432',
      countryCode: 'IR',
      latitude: 35.7575,
      longitude: 51.4106,
      timeZoneId: 'Asia/Tehran',
      status: BRANCH_STATUS.ACTIVE,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    organizationLookup.findStatusById.mockResolvedValue(
      ORGANIZATION_STATUS.ACTIVE,
    );
    branchRepository.findById.mockResolvedValue(makeBranch());
    branchUpdateAuthorization.canUpdateBranch.mockResolvedValue(true);
    branchRepository.update.mockResolvedValue(undefined);

    handler = new UpdateBranchHandler(
      branchRepository as unknown as BranchRepository,
      organizationLookup as unknown as OrganizationLookupPort,
      branchUpdateAuthorization as unknown as BranchUpdateAuthorizationPort,
    );
  });

  it('updates branch fields selectively and persists changes', async () => {
    const branch = makeBranch();
    branchRepository.findById.mockResolvedValue(branch);

    const result = await handler.execute(
      new UpdateBranchCommand('actor-1', 'org-1', 'branch-1', {
        nameFa: 'شعبه جدید',
        nameEn: null,
        cityEn: null,
        latitude: 35.8,
        phoneNumber: null,
        timeZoneId: 'UTC',
      }),
    );

    expect(result).toEqual({ branchId: 'branch-1' });
    expect(branch.nameFa).toBe('شعبه جدید');
    expect(branch.nameEn).toBeNull();
    expect(branch.cityEn).toBeNull();
    expect(branch.addressFa).toBe('تهران، میدان ونک');
    expect(branch.latitude).toBe(35.8);
    expect(branch.longitude).toBe(51.4106);
    expect(branch.phoneNumber).toBeNull();
    expect(branch.timeZoneId).toBe('UTC');
    expect(branchRepository.update).toHaveBeenCalledWith(branch);
  });

  it('throws BranchUpdateForbiddenError when actorUserId is blank', async () => {
    await expect(
      handler.execute(new UpdateBranchCommand('  ', 'org-1', 'branch-1', {})),
    ).rejects.toBeInstanceOf(BranchUpdateForbiddenError);
  });

  it('throws OrganizationNotFoundError when organization does not exist', async () => {
    organizationLookup.findStatusById.mockResolvedValue(null);

    await expect(
      handler.execute(
        new UpdateBranchCommand('actor-1', 'org-1', 'branch-1', {}),
      ),
    ).rejects.toBeInstanceOf(OrganizationNotFoundError);
  });

  it('throws OrganizationSuspendedError when organization is suspended', async () => {
    organizationLookup.findStatusById.mockResolvedValue(
      ORGANIZATION_STATUS.SUSPENDED,
    );

    await expect(
      handler.execute(
        new UpdateBranchCommand('actor-1', 'org-1', 'branch-1', {}),
      ),
    ).rejects.toBeInstanceOf(OrganizationSuspendedError);
  });

  it('throws BranchNotFoundError when branch does not exist', async () => {
    branchRepository.findById.mockResolvedValue(null);

    await expect(
      handler.execute(
        new UpdateBranchCommand('actor-1', 'org-1', 'branch-1', {}),
      ),
    ).rejects.toBeInstanceOf(BranchNotFoundError);
  });

  it('throws BranchUpdateForbiddenError when authorization denies', async () => {
    branchUpdateAuthorization.canUpdateBranch.mockResolvedValue(false);

    await expect(
      handler.execute(
        new UpdateBranchCommand('actor-1', 'org-1', 'branch-1', {
          nameFa: 'Test',
        }),
      ),
    ).rejects.toBeInstanceOf(BranchUpdateForbiddenError);

    expect(branchRepository.update).not.toHaveBeenCalled();
  });
});
