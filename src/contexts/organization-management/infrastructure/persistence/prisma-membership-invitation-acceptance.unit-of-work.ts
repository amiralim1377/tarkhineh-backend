import { Inject, Injectable } from '@nestjs/common';
import {
  TRANSACTION_RUNNER,
  type TransactionContext,
  type TransactionRunner,
} from '../../../../shared/application/ports/transaction-runner.port.js';
import { PrismaTransactionContext } from '../../../../prisma/transaction/prisma-transaction-context.js';
import type {
  MembershipInvitationAcceptanceUnitOfWork,
  MembershipInvitationAcceptanceUnitOfWorkContext,
} from '../../application/ports/membership-invitation-acceptance-unit-of-work.port.js';
import { PrismaMembershipInvitationRepository } from './prisma-membership-invitation.repository.js';
import { PrismaOrganizationMembershipRepository } from './prisma-organization-membership.repository.js';
import { PrismaBranchMembershipRepository } from './prisma-branch-membership.repository.js';

@Injectable()
export class PrismaMembershipInvitationAcceptanceUnitOfWork
  implements MembershipInvitationAcceptanceUnitOfWork
{
  constructor(
    @Inject(TRANSACTION_RUNNER)
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async execute<T>(
    operation: (
      context: MembershipInvitationAcceptanceUnitOfWorkContext,
    ) => Promise<T>,
  ): Promise<T> {
    return this.transactionRunner.execute(async (transactionContext) => {
      const prismaTransactionContext =
        this.getPrismaTransactionContext(transactionContext);

      const transactionClient = prismaTransactionContext.getClient();

      const context: MembershipInvitationAcceptanceUnitOfWorkContext = {
        membershipInvitationRepository:
          new PrismaMembershipInvitationRepository(transactionClient),

        organizationMembershipRepository:
          new PrismaOrganizationMembershipRepository(transactionClient),

        branchMembershipRepository: new PrismaBranchMembershipRepository(
          transactionClient,
        ),
      };

      return operation(context);
    });
  }

  private getPrismaTransactionContext(
    context: TransactionContext,
  ): PrismaTransactionContext {
    if (!(context instanceof PrismaTransactionContext)) {
      throw new TypeError(
        'PrismaMembershipInvitationAcceptanceUnitOfWork requires a PrismaTransactionContext.',
      );
    }

    return context;
  }
}
