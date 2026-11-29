import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '../../../../src/generated/prisma/client.js';
import type { IntegrationTestCleanup } from '../../infrastructure/testing/cleanup/integration-test-cleanup.js';

interface CreateBranchMenuCategoryInput {
  organizationId: string;
  branchId: string;
  menuCategoryId: string;
  isVisible?: boolean;
  displayOrder?: number;
}

export class BranchMenuCategoryFactory {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly cleanup: IntegrationTestCleanup,
  ) {}

  async create(input: CreateBranchMenuCategoryInput) {
    const assignment = await this.prisma.branchMenuCategory.create({
      data: {
        id: randomUUID(),
        organizationId: input.organizationId,
        branchId: input.branchId,
        menuCategoryId: input.menuCategoryId,
        isVisible: input.isVisible ?? true,
        displayOrder: input.displayOrder ?? 0,
      },
    });

    this.cleanup.add(async () => {
      await this.prisma.branchMenuCategory.deleteMany({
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
