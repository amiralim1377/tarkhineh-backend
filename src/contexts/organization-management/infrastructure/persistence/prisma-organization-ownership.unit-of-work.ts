import { Inject, Injectable } from '@nestjs/common';
import {
  TRANSACTION_RUNNER,
  type TransactionContext,
  type TransactionRunner,
} from '../../../../shared/application/ports/transaction-runner.port.js';
import { PrismaTransactionContext } from '../../../../prisma/transaction/prisma-transaction-context.js';
import {
  ORGANIZATION_OWNER_ROLE_PORT,
  type OrganizationOwnerRolePort,
} from '../../../access-control/contracts/organization-owner-role.contract.js';
import type {
  OrganizationOwnershipUnitOfWork,
  OrganizationOwnershipUnitOfWorkContext,
} from '../../application/ports/organization-ownership-unit-of-work.port.js';
import { PrismaOrganizationRepository } from './prisma-organization.repository.js';
import { PrismaOrganizationMembershipRepository } from './prisma-organization-membership.repository.js';

@Injectable()
export class PrismaOrganizationOwnershipUnitOfWork implements OrganizationOwnershipUnitOfWork {
  constructor(
    @Inject(TRANSACTION_RUNNER)
    private readonly transactionRunner: TransactionRunner,

    @Inject(ORGANIZATION_OWNER_ROLE_PORT)
    private readonly organizationOwnerRolePort: OrganizationOwnerRolePort,
  ) {}

  async execute<T>(
    operation: (context: OrganizationOwnershipUnitOfWorkContext) => Promise<T>,
  ): Promise<T> {
    return this.transactionRunner.execute(
      async (transactionContext) => {
        const prismaTransactionContext =
          this.getPrismaTransactionContext(transactionContext);

        const transactionClient = prismaTransactionContext.getClient();

        const context: OrganizationOwnershipUnitOfWorkContext = {
          organizationRepository: new PrismaOrganizationRepository(
            transactionClient,
          ),

          organizationMembershipRepository:
            new PrismaOrganizationMembershipRepository(transactionClient),

          assignOrganizationOwnerRole: (input) =>
            this.organizationOwnerRolePort.assignOwnerRole(
              input,
              transactionContext,
            ),

          transferOrganizationOwnerRole: (input) =>
            this.organizationOwnerRolePort.transferOwnerRole(
              input,
              transactionContext,
            ),
        };

        return operation(context);
      },
      {
        isolationLevel: 'SERIALIZABLE',
        retry: {
          maxAttempts: 3,
        },
      },
    );
  }

  private getPrismaTransactionContext(
    context: TransactionContext,
  ): PrismaTransactionContext {
    if (!(context instanceof PrismaTransactionContext)) {
      throw new TypeError(
        'PrismaOrganizationOwnershipUnitOfWork requires a PrismaTransactionContext.',
      );
    }

    return context;
  }
}
