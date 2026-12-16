import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BRANCH_STATUS,
  ORGANIZATION_STATUS,
} from '../../../contracts/lifecycle-status.contract.js';
import { BranchNotFoundError } from '../../errors/branch-not-found.error.js';
import { BranchReadForbiddenError } from '../../errors/branch-read-forbidden.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import type { BranchReadAuthorizationPort } from '../../ports/branch-read-authorization.port.js';
import type { BranchReadPort } from '../../ports/branch-read.port.js';
import type { OrganizationLookupPort } from '../../ports/organization-lookup.port.js';
import { GetBranchByIdHandler } from './get-branch-by-id.handler.js';
import { GetBranchByIdQuery } from './get-branch-by-id.query.js';

describe('GetBranchByIdHandler', () => {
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

  let handler: GetBranchByIdHandler;

  const sampleBranch = {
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
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    organizationLookup.findStatusById.mockResolvedValue(
      ORGANIZATION_STATUS.ACTIVE,
    );
    branchReadAuthorization.canReadBranch.mockResolvedValue(true);
    branchReadPort.findById.mockResolvedValue(sampleBranch);

    handler = new GetBranchByIdHandler(
      branchReadPort as unknown as BranchReadPort,
      organizationLookup as unknown as OrganizationLookupPort,
      branchReadAuthorization as unknown as BranchReadAuthorizationPort,
    );
  });

  it('returns branch read model for an authorized actor', async () => {
    const result = await handler.execute(
      new GetBranchByIdQuery({
        actorUserId: 'actor-1',
        organizationId: 'org-1',
        branchId: 'branch-1',
      }),
    );

    expect(result).toEqual(sampleBranch);
  });

  it('throws on missing actor, missing org, forbidden, and missing branch', async () => {
    await expect(
      handler.execute(
        new GetBranchByIdQuery({
          actorUserId: ' ',
          organizationId: 'org-1',
          branchId: 'branch-1',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationActorRequiredError);

    organizationLookup.findStatusById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new GetBranchByIdQuery({
          actorUserId: 'actor-1',
          organizationId: 'org-1',
          branchId: 'branch-1',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationNotFoundError);

    branchReadAuthorization.canReadBranch.mockResolvedValueOnce(false);
    await expect(
      handler.execute(
        new GetBranchByIdQuery({
          actorUserId: 'actor-1',
          organizationId: 'org-1',
          branchId: 'branch-1',
        }),
      ),
    ).rejects.toBeInstanceOf(BranchReadForbiddenError);

    branchReadPort.findById.mockResolvedValueOnce(null);
    await expect(
      handler.execute(
        new GetBranchByIdQuery({
          actorUserId: 'actor-1',
          organizationId: 'org-1',
          branchId: 'branch-1',
        }),
      ),
    ).rejects.toBeInstanceOf(BranchNotFoundError);
  });
});
