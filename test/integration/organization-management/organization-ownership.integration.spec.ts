import { randomUUID } from 'node:crypto';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { synchronizeAccessControlRegistry } from '../../../prisma/seed/access-control-seed.js';
import { SYSTEM_ROLE_CODE } from '../../../src/contexts/access-control/domain/roles/system-role-catalog.js';
import { PrismaOrganizationOwnerRoleAdapter } from '../../../src/contexts/access-control/infrastructure/persistence/prisma-organization-owner-role.adapter.js';
import { PrismaIdentityAccessUserLookup } from '../../../src/contexts/identity-access/infrastructure/persistence/prisma-identity-access-user-lookup.repository.js';
import { CreateOrganizationCommand } from '../../../src/contexts/organization-management/application/commands/create-organization/create-organization.command.js';
import { CreateOrganizationHandler } from '../../../src/contexts/organization-management/application/commands/create-organization/create-organization.handler.js';
import { TransferOrganizationOwnershipCommand } from '../../../src/contexts/organization-management/application/commands/transfer-organization-ownership/transfer-organization-ownership.command.js';
import { TransferOrganizationOwnershipHandler } from '../../../src/contexts/organization-management/application/commands/transfer-organization-ownership/transfer-organization-ownership.handler.js';
import { OrganizationSlugAlreadyExistsError } from '../../../src/contexts/organization-management/application/errors/organization-slug-already-exists.error.js';
import { ORGANIZATION_STATUS } from '../../../src/contexts/organization-management/contracts/lifecycle-status.contract.js';
import { Organization } from '../../../src/contexts/organization-management/domain/entities/organization.js';
import { OrganizationMembership } from '../../../src/contexts/organization-management/domain/entities/organization-membership.js';
import { PrismaOrganizationLookupAdapter } from '../../../src/contexts/organization-management/infrastructure/persistence/prisma-organization-lookup.adapter.js';
import { PrismaOrganizationMembershipRepository } from '../../../src/contexts/organization-management/infrastructure/persistence/prisma-organization-membership.repository.js';
import { PrismaOrganizationOwnershipUnitOfWork } from '../../../src/contexts/organization-management/infrastructure/persistence/prisma-organization-ownership.unit-of-work.js';
import { PrismaOrganizationReadRepository } from '../../../src/contexts/organization-management/infrastructure/persistence/prisma-organization-read.repository.js';
import { PrismaOrganizationRepository } from '../../../src/contexts/organization-management/infrastructure/persistence/prisma-organization.repository.js';
import type { PrismaService } from '../../../src/prisma/prisma.service.js';
import { PrismaTransactionRunner } from '../../../src/prisma/transaction/prisma-transaction-runner.js';
import type { Clock } from '../../../src/shared/application/ports/clock.port.js';
import { registerIdentityAccessIntegrationTestContext } from '../identity-access/identity-access-integration-test-context.js';
import { registerIntegrationTestInfrastructure } from '../infrastructure/testing/integration-test-infrastructure.js';

const infrastructure = registerIntegrationTestInfrastructure();
const identityContext =
  registerIdentityAccessIntegrationTestContext(infrastructure);

describe('Organization & Ownership Persistence (Integration)', () => {
  let organizationRepository: PrismaOrganizationRepository;
  let organizationLookup: PrismaOrganizationLookupAdapter;
  let organizationReadRepository: PrismaOrganizationReadRepository;
  let organizationMembershipRepository: PrismaOrganizationMembershipRepository;
  let ownershipUnitOfWork: PrismaOrganizationOwnershipUnitOfWork;
  let createOrganizationHandler: CreateOrganizationHandler;
  let transferOwnershipHandler: TransferOrganizationOwnershipHandler;

  const clock: Clock = {
    now: () => new Date(),
  };

  function scheduleOrganizationCleanup(organizationId: string) {
    infrastructure.cleanup.add(async () => {
      const client = infrastructure.database.client;
      await client.roleAssignment.deleteMany({
        where: {
          organizationMembership: {
            organizationId,
          },
        },
      });
      await client.organizationMembership.deleteMany({
        where: { organizationId },
      });
      await client.organization.deleteMany({
        where: { id: organizationId },
      });
    });
  }

  beforeAll(async () => {
    await infrastructure.database.client.$transaction((tx) =>
      synchronizeAccessControlRegistry(tx),
    );
  });

  beforeEach(() => {
    const prisma = infrastructure.database.client as unknown as PrismaService;
    const txRunner = new PrismaTransactionRunner(prisma);
    const ownerRoleAdapter = new PrismaOrganizationOwnerRoleAdapter(clock);
    const userLookup = new PrismaIdentityAccessUserLookup(prisma);

    organizationRepository = new PrismaOrganizationRepository(prisma);
    organizationLookup = new PrismaOrganizationLookupAdapter(prisma);
    organizationReadRepository = new PrismaOrganizationReadRepository(prisma);
    organizationMembershipRepository =
      new PrismaOrganizationMembershipRepository(prisma);
    ownershipUnitOfWork = new PrismaOrganizationOwnershipUnitOfWork(
      txRunner,
      ownerRoleAdapter,
    );
    createOrganizationHandler = new CreateOrganizationHandler(
      ownershipUnitOfWork,
      userLookup,
    );
    transferOwnershipHandler = new TransferOrganizationOwnershipHandler(
      ownershipUnitOfWork,
      userLookup,
    );
  });

  it('persists, finds, updates, and looks up Organization with slug uniqueness enforcement', async () => {
    const owner = await identityContext.factories.user.create();
    const slug = `org-slug-${randomUUID()}`;
    const org = Organization.create({
      name: 'Tarkhineh Original',
      slug,
      ownerUserId: owner.id,
    });

    scheduleOrganizationCleanup(org.id);
    await organizationRepository.save(org);

    const found = await organizationRepository.findById(org.id);
    expect(found?.id).toBe(org.id);
    expect(found?.name).toBe('Tarkhineh Original');
    expect(found?.slug).toBe(slug);
    expect(await organizationRepository.existsBySlug(slug)).toBe(true);

    expect(await organizationLookup.findStatusById(org.id)).toBe(
      ORGANIZATION_STATUS.ACTIVE,
    );
    expect(await organizationLookup.findSummaryById(org.id)).toEqual({
      id: org.id,
      name: 'Tarkhineh Original',
      status: ORGANIZATION_STATUS.ACTIVE,
    });

    org.rename('Tarkhineh Updated');
    org.suspend();
    await organizationRepository.update(org);

    const reloaded = await organizationReadRepository.findById(org.id);
    expect(reloaded?.name).toBe('Tarkhineh Updated');
    expect(reloaded?.status).toBe(ORGANIZATION_STATUS.SUSPENDED);

    const duplicate = Organization.create({
      name: 'Duplicate Slug',
      slug,
      ownerUserId: owner.id,
    });
    await expect(organizationRepository.save(duplicate)).rejects.toBeInstanceOf(
      OrganizationSlugAlreadyExistsError,
    );
  });

  it('atomically creates Organization, active owner OrganizationMembership, and ORGANIZATION_OWNER RoleAssignment', async () => {
    const owner = await identityContext.factories.user.create();
    const slug = `owned-org-${randomUUID()}`;

    const result = await createOrganizationHandler.execute(
      new CreateOrganizationCommand(owner.id, {
        name: 'Tarkhineh Flagship',
        slug,
      }),
    );
    scheduleOrganizationCleanup(result.organizationId);

    const client = infrastructure.database.client;
    const savedOrg = await client.organization.findUnique({
      where: { id: result.organizationId },
    });
    const ownerMembership = await client.organizationMembership.findUnique({
      where: {
        organizationId_userId: {
          organizationId: result.organizationId,
          userId: owner.id,
        },
      },
    });
    const activeRoleAssignments = await client.roleAssignment.findMany({
      where: {
        organizationMembershipId: ownerMembership!.id,
        revokedAt: null,
      },
      include: {
        role: true,
      },
    });

    expect(savedOrg?.ownerUserId).toBe(owner.id);
    expect(ownerMembership?.status).toBe('ACTIVE');
    expect(activeRoleAssignments).toHaveLength(1);
    expect(activeRoleAssignments[0]?.role.code).toBe(
      SYSTEM_ROLE_CODE.ORGANIZATION_OWNER,
    );
  });

  it('rolls back entire CreateOrganization unit of work on slug conflict inside concurrent or duplicate slug save', async () => {
    const owner = await identityContext.factories.user.create();
    const slug = `conflict-org-${randomUUID()}`;

    const first = await createOrganizationHandler.execute(
      new CreateOrganizationCommand(owner.id, {
        name: 'First Org',
        slug,
      }),
    );
    scheduleOrganizationCleanup(first.organizationId);

    await expect(
      createOrganizationHandler.execute(
        new CreateOrganizationCommand(owner.id, {
          name: 'Second Org',
          slug,
        }),
      ),
    ).rejects.toBeInstanceOf(OrganizationSlugAlreadyExistsError);

    const orgsWithSlug = await infrastructure.database.client.organization.findMany({
      where: { slug },
    });
    expect(orgsWithSlug).toHaveLength(1);
  });

  it('transfers ownership atomically and swaps ORGANIZATION_OWNER RoleAssignment', async () => {
    const originalOwner = await identityContext.factories.user.create();
    const successor = await identityContext.factories.user.create();
    const slug = `transfer-org-${randomUUID()}`;

    const created = await createOrganizationHandler.execute(
      new CreateOrganizationCommand(originalOwner.id, {
        name: 'Transferrable Org',
        slug,
      }),
    );
    scheduleOrganizationCleanup(created.organizationId);

    const successorMembership = OrganizationMembership.create({
      organizationId: created.organizationId,
      userId: successor.id,
      status: 'ACTIVE',
    });
    await organizationMembershipRepository.save(successorMembership);

    const transferResult = await transferOwnershipHandler.execute(
      new TransferOrganizationOwnershipCommand(
        originalOwner.id,
        created.organizationId,
        successor.id,
      ),
    );

    expect(transferResult).toEqual({
      organizationId: created.organizationId,
      ownerUserId: successor.id,
    });

    const client = infrastructure.database.client;
    const reloadedOrg = await client.organization.findUnique({
      where: { id: created.organizationId },
    });
    expect(reloadedOrg?.ownerUserId).toBe(successor.id);

    const oldOwnerMembership = await client.organizationMembership.findUnique({
      where: {
        organizationId_userId: {
          organizationId: created.organizationId,
          userId: originalOwner.id,
        },
      },
    });
    const oldAssignments = await client.roleAssignment.findMany({
      where: {
        organizationMembershipId: oldOwnerMembership!.id,
      },
    });
    expect(oldAssignments).toHaveLength(1);
    expect(oldAssignments[0]?.revokedAt).not.toBeNull();

    const newAssignments = await client.roleAssignment.findMany({
      where: {
        organizationMembershipId: successorMembership.id,
        revokedAt: null,
      },
      include: { role: true },
    });
    expect(newAssignments).toHaveLength(1);
    expect(newAssignments[0]?.role.code).toBe(
      SYSTEM_ROLE_CODE.ORGANIZATION_OWNER,
    );

    const page = await organizationReadRepository.findPageForUser({
      userId: successor.id,
      offset: 0,
      limit: 10,
    });
    expect(page.items.some((item) => item.id === created.organizationId)).toBe(
      true,
    );
  });
});
