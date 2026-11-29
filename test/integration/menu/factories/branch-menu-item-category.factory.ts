import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '../../../../src/generated/prisma/client.js';
import type { IntegrationTestCleanup } from '../../infrastructure/testing/cleanup/integration-test-cleanup.js';

interface CreateBranchMenuItemCategoryInput {
  organizationId: string;
  branchId: string;
  branchMenuItemId: string;
  branchMenuCategoryId: string;
  displayOrder?: number;
}

export class BranchMenuItemCategoryFactory {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly cleanup: IntegrationTestCleanup,
  ) {}

  async create(input: CreateBranchMenuItemCategoryInput) {
    const assignment = await this.prisma.branchMenuItemCategory.create({
      data: {
        id: randomUUID(),
        organizationId: input.organizationId,
        branchId: input.branchId,
        branchMenuItemId: input.branchMenuItemId,
        branchMenuCategoryId: input.branchMenuCategoryId,
        displayOrder: input.displayOrder ?? 0,
      },
    });

    this.cleanup.add(async () => {
      await this.prisma.branchMenuItemCategory.deleteMany({
        where: {
          id: assignment.id,
          organizationId: assignment.organizationId,
          branchId: assignment.branchId,
        },
      });
    });

    return assignment;
  }
}
