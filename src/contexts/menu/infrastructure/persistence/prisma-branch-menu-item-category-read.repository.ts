import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import type {
  BranchMenuItemCategoryReadPort,
  FindBranchMenuItemCategoriesPageInput,
  BranchMenuItemCategoryReadPage,
} from '../../application/ports/branch-menu-item-category-read.port.js';
import { PrismaBranchMenuItemCategoryReadMapper } from './mappers/prisma-branch-menu-item-category-read.mapper.js';
import type { BranchMenuItemCategoryReadModel } from '../../application/queries/branch-menu-item-category.read-model.js';

type BranchMenuItemCategoryReadPrismaClient = Pick<
  Prisma.TransactionClient,
  'branchMenuItemCategory'
>;

const branchMenuItemCategoryReadSelect = {
  id: true,
  organizationId: true,
  branchId: true,
  branchMenuItemId: true,
  branchMenuCategoryId: true,
  displayOrder: true,
  createdAt: true,
  updatedAt: true,

  branchMenuItem: {
    select: {
      id: true,
      organizationId: true,
      branchId: true,
      menuItemId: true,
      priceOverride: true,
      status: true,
      availability: true,
      createdAt: true,
      updatedAt: true,

      menuItem: {
        select: {
          ownerBranchId: true,
          nameFa: true,
          nameEn: true,
          descriptionFa: true,
          descriptionEn: true,
          imageId: true,
          basePrice: true,
          status: true,
        },
      },
    },
  },
} satisfies Prisma.BranchMenuItemCategorySelect;

@Injectable()
export class PrismaBranchMenuItemCategoryReadRepository implements BranchMenuItemCategoryReadPort {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: BranchMenuItemCategoryReadPrismaClient,
  ) {}

  async findPage(
    input: FindBranchMenuItemCategoriesPageInput,
  ): Promise<BranchMenuItemCategoryReadPage> {
    const where: Prisma.BranchMenuItemCategoryWhereInput = {
      organizationId: input.organizationId,
      branchId: input.branchId,
      branchMenuCategoryId: input.branchMenuCategoryId,
    };

    try {
      const [branchMenuItemCategoryRecords, totalItems] = await Promise.all([
        this.prisma.branchMenuItemCategory.findMany({
          where,
          skip: input.offset,
          take: input.limit,
          orderBy: [
            {
              displayOrder: 'asc',
            },
            {
              createdAt: 'asc',
            },
            {
              id: 'asc',
            },
          ],
          select: branchMenuItemCategoryReadSelect,
        }),

        this.prisma.branchMenuItemCategory.count({
          where,
        }),
      ]);

      return {
        items: branchMenuItemCategoryRecords.map((record) =>
          PrismaBranchMenuItemCategoryReadMapper.toReadModel(record),
        ),
        totalItems,
      };
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }
}
