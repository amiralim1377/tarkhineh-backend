import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IdentityAccessUserLookup } from '../../../../identity-access/contracts/user-lookup.contract.js';
import { MEMBERSHIP_STATUS } from '../../../contracts/lifecycle-status.contract.js';
import { InvalidOrganizationDataError } from '../../../domain/errors/invalid-organization-data.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationMemberUserNotActiveError } from '../../errors/organization-member-user-not-active.error.js';
import { OrganizationMemberUserNotFoundError } from '../../errors/organization-member-user-not-found.error.js';
import { OrganizationSlugAlreadyExistsError } from '../../errors/organization-slug-already-exists.error.js';
import type {
  OrganizationOwnershipUnitOfWork,
  OrganizationOwnershipUnitOfWorkContext,
} from '../../ports/organization-ownership-unit-of-work.port.js';
import { CreateOrganizationCommand } from './create-organization.command.js';
import { CreateOrganizationHandler } from './create-organization.handler.js';

describe('CreateOrganizationHandler', () => {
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

  let handler: CreateOrganizationHandler;

  beforeEach(() => {
    vi.clearAllMocks();
    userLookup.findStatusById.mockResolvedValue('ACTIVE');
    organizationRepository.existsBySlug.mockResolvedValue(false);
    organizationRepository.save.mockResolvedValue(undefined);
    organizationMembershipRepository.save.mockResolvedValue(undefined);
    assignOrganizationOwnerRole.mockResolvedValue(undefined);
    vi.mocked(unitOfWork.execute).mockImplementation(async (operation) =>
      operation(uowContext),
    );

    handler = new CreateOrganizationHandler(
      unitOfWork,
      userLookup as unknown as IdentityAccessUserLookup,
    );
  });

  it('creates an organization, active owner membership, and owner role atomically', async () => {
    const command = new CreateOrganizationCommand('  user-1  ', {
      name: '  Tarkhineh Restaurant  ',
      slug: 'Tarkhineh-Group',
    });

    const result = await handler.execute(command);

    expect(result.organizationId).toEqual(expect.any(String));
    expect(userLookup.findStatusById).toHaveBeenCalledWith('user-1');
    expect(organizationRepository.existsBySlug).toHaveBeenCalledWith(
      'tarkhineh-group',
    );
    expect(organizationRepository.save).toHaveBeenCalledTimes(1);
    expect(organizationMembershipRepository.save).toHaveBeenCalledTimes(1);

    const savedOrg = organizationRepository.save.mock.calls[0]?.[0];
    const savedMembership =
      organizationMembershipRepository.save.mock.calls[0]?.[0];

    expect(savedOrg.id).toBe(result.organizationId);
    expect(savedOrg.name).toBe('Tarkhineh Restaurant');
    expect(savedOrg.slug).toBe('tarkhineh-group');
    expect(savedOrg.ownerUserId).toBe('user-1');

    expect(savedMembership.organizationId).toBe(savedOrg.id);
    expect(savedMembership.userId).toBe('user-1');
    expect(savedMembership.status).toBe(MEMBERSHIP_STATUS.ACTIVE);

    expect(assignOrganizationOwnerRole).toHaveBeenCalledWith({
      organizationId: savedOrg.id,
      organizationMembershipId: savedMembership.id,
      assignedByUserId: 'user-1',
    });
  });

  it('reuses the same organization and membership IDs across serializable retries', async () => {
    vi.mocked(unitOfWork.execute).mockImplementation(async (operation) => {
      await operation(uowContext);
      return operation(uowContext);
    });

    const result = await handler.execute(
      new CreateOrganizationCommand('user-1', {
        name: 'Tarkhineh',
        slug: 'tarkhineh',
      }),
    );

    expect(organizationRepository.save).toHaveBeenCalledTimes(2);
    expect(organizationRepository.save.mock.calls[0]?.[0].id).toBe(
      result.organizationId,
    );
    expect(organizationRepository.save.mock.calls[1]?.[0].id).toBe(
      result.organizationId,
    );
    expect(organizationMembershipRepository.save.mock.calls[0]?.[0].id).toBe(
      organizationMembershipRepository.save.mock.calls[1]?.[0].id,
    );
  });

  it('throws OrganizationActorRequiredError when actorUserId is blank', async () => {
    await expect(
      handler.execute(
        new CreateOrganizationCommand('   ', {
          name: 'Tarkhineh',
          slug: 'tarkhineh',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationActorRequiredError);

    expect(userLookup.findStatusById).not.toHaveBeenCalled();
    expect(unitOfWork.execute).not.toHaveBeenCalled();
  });

  it('throws OrganizationMemberUserNotFoundError when user does not exist', async () => {
    userLookup.findStatusById.mockResolvedValue(null);

    await expect(
      handler.execute(
        new CreateOrganizationCommand('missing-user', {
          name: 'Tarkhineh',
          slug: 'tarkhineh',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationMemberUserNotFoundError);

    expect(unitOfWork.execute).not.toHaveBeenCalled();
  });

  it('throws OrganizationMemberUserNotActiveError when user is not active', async () => {
    userLookup.findStatusById.mockResolvedValue('SUSPENDED');

    await expect(
      handler.execute(
        new CreateOrganizationCommand('user-1', {
          name: 'Tarkhineh',
          slug: 'tarkhineh',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationMemberUserNotActiveError);

    expect(unitOfWork.execute).not.toHaveBeenCalled();
  });

  it('throws domain validation errors before starting the unit of work', async () => {
    await expect(
      handler.execute(
        new CreateOrganizationCommand('user-1', {
          name: '   ',
          slug: 'tarkhineh',
        }),
      ),
    ).rejects.toBeInstanceOf(InvalidOrganizationDataError);

    await expect(
      handler.execute(
        new CreateOrganizationCommand('user-1', {
          name: 'Tarkhineh',
          slug: 'Invalid Slug!',
        }),
      ),
    ).rejects.toBeInstanceOf(InvalidOrganizationDataError);

    expect(unitOfWork.execute).not.toHaveBeenCalled();
  });

  it('throws OrganizationSlugAlreadyExistsError when slug already exists', async () => {
    organizationRepository.existsBySlug.mockResolvedValue(true);

    await expect(
      handler.execute(
        new CreateOrganizationCommand('user-1', {
          name: 'Tarkhineh',
          slug: 'tarkhineh',
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationSlugAlreadyExistsError);

    expect(organizationRepository.save).not.toHaveBeenCalled();
    expect(organizationMembershipRepository.save).not.toHaveBeenCalled();
    expect(assignOrganizationOwnerRole).not.toHaveBeenCalled();
  });
});
