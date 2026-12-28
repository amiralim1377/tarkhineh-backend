import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BRANCH_STATUS,
  ORGANIZATION_STATUS,
} from '../../../contracts/lifecycle-status.contract.js';
import { InvalidBranchDataError } from '../../../domain/errors/invalid-branch-data.error.js';
import { BranchCreationForbiddenError } from '../../errors/branch-creation-forbidden.error.js';
import { BranchSlugAlreadyExistsError } from '../../errors/branch-slug-already-exists.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import { OrganizationSuspendedError } from '../../errors/organization-suspended.error.js';
import type { BranchCreationAuthorizationPort } from '../../ports/branch-creation-authorization.port.js';
import type { BranchRepository } from '../../ports/branch-repository.port.js';
import type { OrganizationLookupPort } from '../../ports/organization-lookup.port.js';
import { CreateBranchCommand } from './create-branch.command.js';
import { CreateBranchHandler } from './create-branch.handler.js';

describe('CreateBranchHandler', () => {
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

  const branchCreationAuthorization = {
    canCreateBranch: vi.fn(),
  };

  let handler: CreateBranchHandler;

  function makeCommand(
    actorUserId = 'actor-1',
    organizationId = 'org-1',
    slug = 'vanak',
  ) {
    return new CreateBranchCommand(actorUserId, {
      organizationId,
      nameFa: 'شعبه ونک',
      nameEn: 'Vanak Branch',
      slug,
      phoneNumber: '+982188888888',
      addressFa: 'تهران، میدان ونک',
      addressEn: 'Vanak Square, Tehran',
      cityFa: 'تهران',
      cityEn: 'Tehran',
      postalCode: '1998765432',
      countryCode: 'IR',
      latitude: 35.7575,
      longitude: 51.4106,
      timeZoneId: 'Asia/Tehran',
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    organizationLookup.findStatusById.mockResolvedValue(
      ORGANIZATION_STATUS.ACTIVE,
    );
    branchCreationAuthorization.canCreateBranch.mockResolvedValue(true);
    branchRepository.existsBySlug.mockResolvedValue(false);
    branchRepository.save.mockResolvedValue(undefined);

    handler = new CreateBranchHandler(
      branchRepository as unknown as BranchRepository,
      organizationLookup as unknown as OrganizationLookupPort,
      branchCreationAuthorization as unknown as BranchCreationAuthorizationPort,
    );
  });

  it('creates and persists a new active branch for an authorized actor', async () => {
    const result = await handler.execute(
      makeCommand('  actor-1  ', '  org-1  '),
    );

    expect(result.branchId).toEqual(expect.any(String));
    expect(organizationLookup.findStatusById).toHaveBeenCalledWith('org-1');
    expect(branchCreationAuthorization.canCreateBranch).toHaveBeenCalledWith({
      actorUserId: 'actor-1',
      organizationId: 'org-1',
    });
    expect(branchRepository.existsBySlug).toHaveBeenCalledWith(
      'org-1',
      'vanak',
    );
    expect(branchRepository.save).toHaveBeenCalledTimes(1);

    const savedBranch = branchRepository.save.mock.calls[0]?.[0];
    expect(savedBranch.id).toBe(result.branchId);
    expect(savedBranch.status).toBe(BRANCH_STATUS.ACTIVE);
  });

  it('throws BranchCreationForbiddenError when actorUserId is blank', async () => {
    await expect(handler.execute(makeCommand('   '))).rejects.toBeInstanceOf(
      BranchCreationForbiddenError,
    );
    expect(organizationLookup.findStatusById).not.toHaveBeenCalled();
  });

  it('throws InvalidBranchDataError when organizationId is blank', async () => {
    await expect(
      handler.execute(makeCommand('actor-1', '   ')),
    ).rejects.toBeInstanceOf(InvalidBranchDataError);
    expect(organizationLookup.findStatusById).not.toHaveBeenCalled();
  });

  it('throws OrganizationNotFoundError when organization does not exist', async () => {
    organizationLookup.findStatusById.mockResolvedValue(null);

    await expect(handler.execute(makeCommand())).rejects.toBeInstanceOf(
      OrganizationNotFoundError,
    );
    expect(branchCreationAuthorization.canCreateBranch).not.toHaveBeenCalled();
  });

  it('throws OrganizationSuspendedError when organization is suspended', async () => {
    organizationLookup.findStatusById.mockResolvedValue(
      ORGANIZATION_STATUS.SUSPENDED,
    );

    await expect(handler.execute(makeCommand())).rejects.toBeInstanceOf(
      OrganizationSuspendedError,
    );
    expect(branchCreationAuthorization.canCreateBranch).not.toHaveBeenCalled();
  });

  it('throws BranchCreationForbiddenError when authorization denies', async () => {
    branchCreationAuthorization.canCreateBranch.mockResolvedValue(false);

    await expect(handler.execute(makeCommand())).rejects.toBeInstanceOf(
      BranchCreationForbiddenError,
    );
    expect(branchRepository.save).not.toHaveBeenCalled();
  });

  it('throws BranchSlugAlreadyExistsError when branch slug already exists in organization', async () => {
    branchRepository.existsBySlug.mockResolvedValue(true);

    await expect(handler.execute(makeCommand())).rejects.toBeInstanceOf(
      BranchSlugAlreadyExistsError,
    );
    expect(branchRepository.save).not.toHaveBeenCalled();
  });
});
