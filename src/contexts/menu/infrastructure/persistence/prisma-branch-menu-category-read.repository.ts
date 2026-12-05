import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import type {
  BranchMenuCategoryReadPort,
  FindBranchMenuCategoryByIdInput,
  FindBranchMenuCategoriesPageInput,
  BranchMenuCategoryReadPage,
} from '../../application/ports/branch-menu-category-read.port.js';
import { PrismaBranchMenuCategoryReadMapper } from './mappers/prisma-branch-menu-category-read.mapper.js';
import type { BranchMenuCategoryReadModel } from '../../application/queries/branch-menu-category.read-model.js';

type BranchMenuCategoryReadPrismaClient = Pick<
  Prisma.TransactionClient,
  'branchMenuCategory'
>;

const branchMenuCategoryReadSelect = {
  id: true,
  organizationId: true,
  branchId: true,
  menuCategoryId: true,
  isVisible: true,
  displayOrder: true,
  createdAt: true,
  updatedAt: true,

  menuCategory: {
    select: {
      nameFa: true,
      nameEn: true,
      descriptionFa: true,
      descriptionEn: true,
      imageId: true,
      status: true,
    },
  },
} satisfies Prisma.BranchMenuCategorySelect;

@Injectable()
export class PrismaBranchMenuCategoryReadRepository implements BranchMenuCategoryReadPort {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: BranchMenuCategoryReadPrismaClient,
  ) {}

  async findById(
    input: FindBranchMenuCategoryByIdInput,
  ): Promise<BranchMenuCategoryReadModel | null> {
    let branchMenuCategoryRecord;

    try {
      branchMenuCategoryRecord =
        await this.prisma.branchMenuCategory.findUnique({
          where: {
            id_branchId_organizationId: {
              id: input.branchMenuCategoryId,
              branchId: input.branchId,
              organizationId: input.organizationId,
            },
          },
          select: branchMenuCategoryReadSelect,
        });
    } catch (error) {
      throw normalizePrismaError(error);
    }

    if (!branchMenuCategoryRecord) {
      return null;
    }

    return PrismaBranchMenuCategoryReadMapper.toReadModel(
      branchMenuCategoryRecord,
    );
  }

  async findPage(
    input: FindBranchMenuCategoriesPageInput,
  ): Promise<BranchMenuCategoryReadPage> {
    const search = input.search?.trim();

    const categoryWhere: Prisma.MenuCategoryWhereInput = {
      ...(input.categoryStatus === undefined
        ? {}
        : {
            status: input.categoryStatus,
          }),

      ...(search
        ? {
            OR: [
              {
                nameFa: {
                  contains: search,
                  mode: 'insensitive',
                },
              },
              {
                nameEn: {
                  contains: search,
                  mode: 'insensitive',
                },
              },
            ],
          }
        : {}),
    };

    const hasCategoryFilter =
      input.categoryStatus !== undefined || Boolean(search);

    const where: Prisma.BranchMenuCategoryWhereInput = {
      organizationId: input.organizationId,
      branchId: input.branchId,

      ...(input.isVisible === undefined
        ? {}
        : {
            isVisible: input.isVisible,
          }),

      ...(hasCategoryFilter
        ? {
            menuCategory: {
              is: categoryWhere,
            },
          }
        : {}),
    };

    try {
      const [branchMenuCategoryRecords, totalItems] = await Promise.all([
        this.prisma.branchMenuCategory.findMany({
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
          select: branchMenuCategoryReadSelect,
        }),

        this.prisma.branchMenuCategory.count({
          where,
        }),
      ]);

      return {
        items: branchMenuCategoryRecords.map((record) =>
          PrismaBranchMenuCategoryReadMapper.toReadModel(record),
        ),
        totalItems,
      };
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }
}
