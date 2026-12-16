import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaTransactionContext } from '../../../../prisma/transaction/prisma-transaction-context.js';
import type { Clock } from '../../../../shared/application/ports/clock.port.js';
import { SYSTEM_ROLE_CODE } from '../../domain/roles/system-role-catalog.js';
import type { PersistedRoleWithPermissions } from './access-control-persistence.mapper.js';
import { PrismaOrganizationOwnerRoleAdapter } from './prisma-organization-owner-role.adapter.js';

describe('PrismaOrganizationOwnerRoleAdapter', () => {
  const fixedNow = new Date('2026-06-01T12:00:00.000Z');
  const clock: Clock = {
    now: () => fixedNow,
  };

  function makeOwnerRoleRecord(): PersistedRoleWithPermissions {
    return {
      id: 'role-owner-id',
      code: SYSTEM_ROLE_CODE.ORGANIZATION_OWNER,
      name: 'Organization Owner',
      description: 'Full organization ownership',
      definitionScope: 'SYSTEM',
      assignmentTarget: 'ORGANIZATION',
      organizationId: null,
      isAssignable: false,
      status: 'ACTIVE',
      createdById: null,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      permissions: [
        {
          roleId: 'role-owner-id',
          permissionId: 'perm-1',
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
          permission: {
            code: 'organization.read',
          },
        },
      ],
    } as PersistedRoleWithPermissions;
  }

  let adapter: PrismaOrganizationOwnerRoleAdapter;

  beforeEach(() => {
    vi.clearAllMocks();
    adapter = new PrismaOrganizationOwnerRoleAdapter(clock);
  });

  it('assignOwnerRole creates a RoleAssignment for the system ORGANIZATION_OWNER role', async () => {
    const roleFindFirst = vi.fn().mockResolvedValue(makeOwnerRoleRecord());
    const roleAssignmentCreate = vi.fn().mockResolvedValue({});

    const tx = {
      role: { findFirst: roleFindFirst },
      roleAssignment: { create: roleAssignmentCreate },
    } as unknown as Prisma.TransactionClient;

    await adapter.assignOwnerRole(
      {
        organizationId: 'org-1',
        organizationMembershipId: 'om-1',
        assignedByUserId: 'user-1',
      },
      new PrismaTransactionContext(tx),
    );

    expect(roleFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          definitionScope: 'SYSTEM',
          code: SYSTEM_ROLE_CODE.ORGANIZATION_OWNER,
          organizationId: null,
        },
      }),
    );
    expect(roleAssignmentCreate).toHaveBeenCalledTimes(1);
    const createdData = roleAssignmentCreate.mock.calls[0]?.[0]?.data;
    expect(createdData).toEqual(
      expect.objectContaining({
        roleId: 'role-owner-id',
        organizationMembershipId: 'om-1',
        branchMembershipId: null,
        assignedById: 'user-1',
        createdAt: fixedNow,
        revokedAt: null,
      }),
    );
  });

  it('transferOwnerRole revokes previous owner assignment and assigns new owner', async () => {
    const roleFindFirst = vi.fn().mockResolvedValue(makeOwnerRoleRecord());
    const roleAssignmentFindFirst = vi
      .fn()
      .mockResolvedValueOnce({
        id: 'assign-old',
        roleId: 'role-owner-id',
        organizationMembershipId: 'om-old',
        branchMembershipId: null,
        assignedById: 'owner-old',
        createdAt: new Date('2026-05-01T00:00:00.000Z'),
        revokedAt: null,
      })
      .mockResolvedValueOnce(null);
    const roleAssignmentUpdate = vi.fn().mockResolvedValue({});
    const roleAssignmentCreate = vi.fn().mockResolvedValue({});

    const tx = {
      role: { findFirst: roleFindFirst },
      roleAssignment: {
        findFirst: roleAssignmentFindFirst,
        update: roleAssignmentUpdate,
        create: roleAssignmentCreate,
      },
    } as unknown as Prisma.TransactionClient;

    await adapter.transferOwnerRole(
      {
        organizationId: 'org-1',
        previousOwnerMembershipId: 'om-old',
        newOwnerMembershipId: 'om-new',
        assignedByUserId: 'owner-old',
      },
      new PrismaTransactionContext(tx),
    );

    expect(roleAssignmentUpdate).toHaveBeenCalledWith({
      where: { id: 'assign-old' },
      data: { revokedAt: fixedNow },
    });
    expect(roleAssignmentCreate).toHaveBeenCalledTimes(1);
    expect(roleAssignmentCreate.mock.calls[0]?.[0]?.data).toEqual(
      expect.objectContaining({
        roleId: 'role-owner-id',
        organizationMembershipId: 'om-new',
        assignedById: 'owner-old',
        createdAt: fixedNow,
      }),
    );
  });
});
