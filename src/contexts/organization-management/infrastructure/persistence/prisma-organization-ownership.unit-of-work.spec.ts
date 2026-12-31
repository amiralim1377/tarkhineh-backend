import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaTransactionContext } from '../../../../prisma/transaction/prisma-transaction-context.js';
import type {
  TransactionContext,
  TransactionRunner,
} from '../../../../shared/application/ports/transaction-runner.port.js';
import type { OrganizationOwnerRolePort } from '../../../access-control/contracts/organization-owner-role.contract.js';
import { PrismaOrganizationMembershipRepository } from './prisma-organization-membership.repository.js';
import { PrismaOrganizationOwnershipUnitOfWork } from './prisma-organization-ownership.unit-of-work.js';
import { PrismaOrganizationRepository } from './prisma-organization.repository.js';

describe('PrismaOrganizationOwnershipUnitOfWork', () => {
  const transactionRunner: TransactionRunner = {
    execute: vi.fn(),
  };

  const organizationOwnerRolePort: OrganizationOwnerRolePort = {
    assignOwnerRole: vi.fn(),
    transferOwnerRole: vi.fn(),
  };

  let uow: PrismaOrganizationOwnershipUnitOfWork;

  beforeEach(() => {
    vi.clearAllMocks();
    uow = new PrismaOrganizationOwnershipUnitOfWork(
      transactionRunner,
      organizationOwnerRolePort,
    );
  });

  it('executes operation inside SERIALIZABLE transaction with maxAttempts 3 and exposes ownership context', async () => {
    const txClient = {
      organization: {},
      organizationMembership: {},
    } as unknown as Prisma.TransactionClient;
    const txContext = new PrismaTransactionContext(txClient);

    vi.mocked(transactionRunner.execute).mockImplementation(
      async (operation) => operation(txContext),
    );

    const result = await uow.execute(async (context) => {
      expect(context.organizationRepository).toBeInstanceOf(
        PrismaOrganizationRepository,
      );
      expect(context.organizationMembershipRepository).toBeInstanceOf(
        PrismaOrganizationMembershipRepository,
      );

      await context.assignOrganizationOwnerRole({
        organizationId: 'org-1',
        organizationMembershipId: 'mem-1',
        assignedByUserId: 'user-1',
      });

      await context.transferOrganizationOwnerRole({
        organizationId: 'org-1',
        previousOwnerMembershipId: 'mem-1',
        newOwnerMembershipId: 'mem-2',
        assignedByUserId: 'user-1',
      });

      return 'ok';
    });

    expect(result).toBe('ok');
    expect(transactionRunner.execute).toHaveBeenCalledWith(
      expect.any(Function),
      {
        isolationLevel: 'SERIALIZABLE',
        retry: { maxAttempts: 3 },
      },
    );
    expect(organizationOwnerRolePort.assignOwnerRole).toHaveBeenCalledWith(
      {
        organizationId: 'org-1',
        organizationMembershipId: 'mem-1',
        assignedByUserId: 'user-1',
      },
      txContext,
    );
    expect(organizationOwnerRolePort.transferOwnerRole).toHaveBeenCalledWith(
      {
        organizationId: 'org-1',
        previousOwnerMembershipId: 'mem-1',
        newOwnerMembershipId: 'mem-2',
        assignedByUserId: 'user-1',
      },
      txContext,
    );
  });

  it('throws TypeError when transaction context is not PrismaTransactionContext', async () => {
    const fakeContext = {} as TransactionContext;
    vi.mocked(transactionRunner.execute).mockImplementation(
      async (operation) => operation(fakeContext),
    );

    await expect(uow.execute(async () => 'ok')).rejects.toBeInstanceOf(
      TypeError,
    );
  });
});
