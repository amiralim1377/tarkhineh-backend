import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { PrismaTransactionContext } from '../../../../prisma/transaction/prisma-transaction-context.js';
import { CLOCK, type Clock } from '../../../../shared/application/ports/clock.port.js';
import type { TransactionContext } from '../../../../shared/application/ports/transaction-runner.port.js';
import type {
  AssignOrganizationOwnerRoleInput,
  OrganizationOwnerRolePort,
  TransferOrganizationOwnerRoleInput,
} from '../../contracts/organization-owner-role.contract.js';
import { RoleAssignment } from '../../domain/role-assignments/role-assignment.js';
import { SYSTEM_ROLE_CODE } from '../../domain/roles/system-role-catalog.js';
import {
  mapRoleAssignmentRecordToDomain,
  mapRoleToDomain,
  ROLE_WITH_PERMISSIONS,
} from './access-control-persistence.mapper.js';
import { PrismaRoleAssignmentRepository } from './prisma-role-assignment.repository.js';

@Injectable()
export class PrismaOrganizationOwnerRoleAdapter
  implements OrganizationOwnerRolePort
{
  constructor(
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  async assignOwnerRole(
    input: AssignOrganizationOwnerRoleInput,
    transactionContext: TransactionContext,
  ): Promise<void> {
    const tx = this.getPrismaClient(transactionContext);

    try {
      const ownerRole = await this.loadOwnerSystemRole(tx);
      const roleAssignmentRepository = new PrismaRoleAssignmentRepository(tx);

      const assignment = RoleAssignment.createForOrganizationOwner({
        role: ownerRole,
        organizationMembership: {
          id: input.organizationMembershipId,
          organizationId: input.organizationId,
        },
        assignedById: input.assignedByUserId,
        createdAt: this.clock.now(),
      });

      await roleAssignmentRepository.save(assignment);
    } catch (error: unknown) {
      throw normalizePrismaError(error);
    }
  }

  async transferOwnerRole(
    input: TransferOrganizationOwnerRoleInput,
    transactionContext: TransactionContext,
  ): Promise<void> {
    const tx = this.getPrismaClient(transactionContext);

    try {
      const ownerRole = await this.loadOwnerSystemRole(tx);
      const roleId = ownerRole.getId().getValue();
      const roleAssignmentRepository = new PrismaRoleAssignmentRepository(tx);
      const now = this.clock.now();

      const previousAssignmentRecord = await tx.roleAssignment.findFirst({
        where: {
          roleId,
          organizationMembershipId: input.previousOwnerMembershipId,
          revokedAt: null,
        },
        select: {
          id: true,
          roleId: true,
          organizationMembershipId: true,
          branchMembershipId: true,
          assignedById: true,
          createdAt: true,
          revokedAt: true,
        },
      });

      if (previousAssignmentRecord) {
        const previousAssignment = mapRoleAssignmentRecordToDomain({
          record: previousAssignmentRecord,
          role: ownerRole,
          organizationMembership: {
            id: input.previousOwnerMembershipId,
            organizationId: input.organizationId,
          },
          branchMembership: null,
        });

        const revokedAt =
          now.getTime() < previousAssignment.createdAt.getTime()
            ? previousAssignment.createdAt
            : now;

        if (previousAssignment.revoke(revokedAt)) {
          await roleAssignmentRepository.update(previousAssignment);
        }
      }

      const alreadyAssigned = await roleAssignmentRepository.existsActiveForTarget({
        roleId,
        organizationMembershipId: input.newOwnerMembershipId,
      });

      if (!alreadyAssigned) {
        const nextAssignment = RoleAssignment.createForOrganizationOwner({
          role: ownerRole,
          organizationMembership: {
            id: input.newOwnerMembershipId,
            organizationId: input.organizationId,
          },
          assignedById: input.assignedByUserId,
          createdAt: now,
        });

        await roleAssignmentRepository.save(nextAssignment);
      }
    } catch (error: unknown) {
      throw normalizePrismaError(error);
    }
  }

  private async loadOwnerSystemRole(tx: Prisma.TransactionClient) {
    const roleRecord = await tx.role.findFirst({
      where: {
        definitionScope: 'SYSTEM',
        code: SYSTEM_ROLE_CODE.ORGANIZATION_OWNER,
        organizationId: null,
      },
      include: ROLE_WITH_PERMISSIONS,
    });

    if (!roleRecord) {
      throw new Error(
        'System role "ORGANIZATION_OWNER" is not synchronized in the database.',
      );
    }

    const role = mapRoleToDomain(roleRecord);

    if (!role.isEffectiveForAuthorization()) {
      throw new Error(
        'System role "ORGANIZATION_OWNER" is not active for assignment.',
      );
    }

    return role;
  }

  private getPrismaClient(
    transactionContext: TransactionContext,
  ): Prisma.TransactionClient {
    if (!(transactionContext instanceof PrismaTransactionContext)) {
      throw new TypeError(
        'PrismaOrganizationOwnerRoleAdapter requires a PrismaTransactionContext.',
      );
    }

    return transactionContext.getClient();
  }
}
