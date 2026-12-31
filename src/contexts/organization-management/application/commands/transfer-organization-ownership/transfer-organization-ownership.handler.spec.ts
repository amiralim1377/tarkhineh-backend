import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IdentityAccessUserLookup } from '../../../../identity-access/contracts/user-lookup.contract.js';
import { MEMBERSHIP_STATUS } from '../../../contracts/lifecycle-status.contract.js';
import { Organization } from '../../../domain/entities/organization.js';
import { OrganizationMembership } from '../../../domain/entities/organization-membership.js';
import { InvalidOrganizationDataError } from '../../../domain/errors/invalid-organization-data.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationMemberUserNotActiveError } from '../../errors/organization-member-user-not-active.error.js';
import { OrganizationMemberUserNotFoundError } from '../../errors/organization-member-user-not-found.error.js';
import { OrganizationMembershipNotActiveError } from '../../errors/organization-membership-not-active.error.js';
import { OrganizationMembershipNotFoundError } from '../../errors/organization-membership-not-found.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import { OrganizationOwnershipTransferForbiddenError } from '../../errors/organization-ownership-transfer-forbidden.error.js';
import { OrganizationSuspendedError } from '../../errors/organization-suspended.error.js';
import type {
  OrganizationOwnershipUnitOfWork,
  OrganizationOwnershipUnitOfWorkContext,
} from '../../ports/organization-ownership-unit-of-work.port.js';
import { TransferOrganizationOwnershipCommand } from './transfer-organization-ownership.command.js';
import { TransferOrganizationOwnershipHandler } from './transfer-organization-ownership.handler.js';

describe('TransferOrganizationOwnershipHandler', () => {
  const organizationRepository = {
    save: vi.fn(),
    update: vi.fn(),
    findById: vi.fn(),
    existsBySlug: vi.fn(),
  };

  const organizationMembershipRepository = {
    save: vi.fn(),
    update: vi.fn(),
    findById: vi.fn(),
    findByOrganizationAndUser: vi.fn(),
  };

  const assignOrganizationOwnerRole = vi.fn();
  const transferOrganizationOwnerRole = vi.fn();

  const uowContext: OrganizationOwnershipUnitOfWorkContext = {
    organizationRepository,
    organizationMembershipRepository,
    assignOrganizationOwnerRole,
    transferOrganizationOwnerRole,
  };

  const unitOfWork: OrganizationOwnershipUnitOfWork = {
    execute: vi.fn(async (operation) => operation(uowContext)),
  };

  const userLookup = {
    findStatusById: vi.fn(),
  };

  let handler: TransferOrganizationOwnershipHandler;

  function makeOrg(status: 'ACTIVE' | 'SUSPENDED' = 'ACTIVE') {
    return Organization.reconstitute({
      id: 'org-1',
      name: 'Tarkhineh',
      slug: 'tarkhineh',
      ownerUserId: 'owner-1',
      status,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
  }

  function makeMembership(
    id: string,
    userId: string,
    status: 'ACTIVE' | 'SUSPENDED' = 'ACTIVE',
  ) {
    return OrganizationMembership.reconstitute({
      id,
      organizationId: 'org-1',
      userId,
      status,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    userLookup.findStatusById.mockResolvedValue('ACTIVE');
    organizationRepository.findById.mockResolvedValue(makeOrg('ACTIVE'));
    organizationMembershipRepository.findByOrganizationAndUser.mockImplementation(
      async (_orgId, userId) => {
        if (userId === 'owner-1') return makeMembership('mem-old', 'owner-1');
        if (userId === 'user-2') return makeMembership('mem-new', 'user-2');
        return null;
      },
    );
    organizationRepository.update.mockResolvedValue(undefined);
    transferOrganizationOwnerRole.mockResolvedValue(undefined);
    vi.mocked(unitOfWork.execute).mockImplementation(async (operation) =>
      operation(uowContext),
    );

    handler = new TransferOrganizationOwnershipHandler(
      unitOfWork,
      userLookup as unknown as IdentityAccessUserLookup,
    );
  });

  it('transfers ownership and swaps owner role assignment atomically', async () => {
    const org = makeOrg('ACTIVE');
    organizationRepository.findById.mockResolvedValue(org);

    const result = await handler.execute(
      new TransferOrganizationOwnershipCommand('owner-1', 'org-1', 'user-2'),
    );

    expect(result).toEqual({ organizationId: 'org-1', ownerUserId: 'user-2' });
    expect(org.ownerUserId).toBe('user-2');
    expect(organizationRepository.update).toHaveBeenCalledWith(org);
    expect(transferOrganizationOwnerRole).toHaveBeenCalledWith({
      organizationId: 'org-1',
      previousOwnerMembershipId: 'mem-old',
      newOwnerMembershipId: 'mem-new',
      assignedByUserId: 'owner-1',
    });
  });

  it('is idempotent when transferring ownership to the current owner', async () => {
    const result = await handler.execute(
      new TransferOrganizationOwnershipCommand('owner-1', 'org-1', 'owner-1'),
    );

    expect(result).toEqual({
      organizationId: 'org-1',
      ownerUserId: 'owner-1',
    });
    expect(organizationRepository.update).not.toHaveBeenCalled();
    expect(transferOrganizationOwnerRole).not.toHaveBeenCalled();
  });

  it('throws OrganizationActorRequiredError when actorUserId is blank', async () => {
    await expect(
      handler.execute(
        new TransferOrganizationOwnershipCommand('  ', 'org-1', 'user-2'),
      ),
    ).rejects.toBeInstanceOf(OrganizationActorRequiredError);
  });

  it('throws InvalidOrganizationDataError when newOwnerUserId is blank', async () => {
    await expect(
      handler.execute(
        new TransferOrganizationOwnershipCommand('owner-1', 'org-1', '   '),
      ),
    ).rejects.toBeInstanceOf(InvalidOrganizationDataError);
  });

  it('throws OrganizationNotFoundError when organization does not exist', async () => {
    organizationRepository.findById.mockResolvedValue(null);

    await expect(
      handler.execute(
        new TransferOrganizationOwnershipCommand('owner-1', 'org-1', 'user-2'),
      ),
    ).rejects.toBeInstanceOf(OrganizationNotFoundError);
  });

  it('throws OrganizationOwnershipTransferForbiddenError when actor is not current owner', async () => {
    await expect(
      handler.execute(
        new TransferOrganizationOwnershipCommand(
          'not-owner',
          'org-1',
          'user-2',
        ),
      ),
    ).rejects.toBeInstanceOf(OrganizationOwnershipTransferForbiddenError);
  });

  it('throws OrganizationSuspendedError when organization is suspended', async () => {
    organizationRepository.findById.mockResolvedValue(makeOrg('SUSPENDED'));

    await expect(
      handler.execute(
        new TransferOrganizationOwnershipCommand('owner-1', 'org-1', 'user-2'),
      ),
    ).rejects.toBeInstanceOf(OrganizationSuspendedError);
  });

  it('throws OrganizationMemberUserNotFoundError when target user does not exist', async () => {
    userLookup.findStatusById.mockResolvedValue(null);

    await expect(
      handler.execute(
        new TransferOrganizationOwnershipCommand('owner-1', 'org-1', 'user-2'),
      ),
    ).rejects.toBeInstanceOf(OrganizationMemberUserNotFoundError);
  });

  it('throws OrganizationMemberUserNotActiveError when target user is inactive', async () => {
    userLookup.findStatusById.mockResolvedValue('SUSPENDED');

    await expect(
      handler.execute(
        new TransferOrganizationOwnershipCommand('owner-1', 'org-1', 'user-2'),
      ),
    ).rejects.toBeInstanceOf(OrganizationMemberUserNotActiveError);
  });

  it('throws OrganizationMembershipNotFoundError when target user is not a member', async () => {
    organizationMembershipRepository.findByOrganizationAndUser.mockResolvedValue(
      null,
    );

    await expect(
      handler.execute(
        new TransferOrganizationOwnershipCommand('owner-1', 'org-1', 'user-2'),
      ),
    ).rejects.toBeInstanceOf(OrganizationMembershipNotFoundError);
  });

  it('throws OrganizationMembershipNotActiveError when target membership is not active', async () => {
    organizationMembershipRepository.findByOrganizationAndUser.mockResolvedValue(
      makeMembership('mem-new', 'user-2', MEMBERSHIP_STATUS.SUSPENDED),
    );

    await expect(
      handler.execute(
        new TransferOrganizationOwnershipCommand('owner-1', 'org-1', 'user-2'),
      ),
    ).rejects.toBeInstanceOf(OrganizationMembershipNotActiveError);
  });
});
