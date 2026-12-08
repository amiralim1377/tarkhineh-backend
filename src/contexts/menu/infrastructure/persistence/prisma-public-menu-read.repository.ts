import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import type {
  PublicMenuReadPort,
  FindPublicBranchMenuCategoriesInput,
  FindPublicBranchMenuCategoryItemsPageInput,
} from '../../application/ports/public-menu-read.port.js';
import type {
  PublicBranchMenuItemsPageReadModel,
  PublicBranchMenuCategoryReadModel,
} from '../../application/queries/public-menu.read-model.js';
import { PrismaPublicMenuReadMapper } from './mappers/prisma-public-menu-read.mapper.js';

type PublicMenuReadPrismaClient = Pick<
  Prisma.TransactionClient,
  'branchMenuCategory' | 'branchMenuItemCategory'
>;

const publicBranchMenuCategorySelect = {
  id: true,
  menuCategoryId: true,
  displayOrder: true,

  menuCategory: {
    select: {
      nameFa: true,
      nameEn: true,
      descriptionFa: true,
      descriptionEn: true,
      imageId: true,
    },
  },
} satisfies Prisma.BranchMenuCategorySelect;

const publicBranchMenuItemCategorySelect = {
  displayOrder: true,

  branchMenuItem: {
    select: {
      id: true,
      menuItemId: true,
      priceOverride: true,
      availability: true,

      menuItem: {
        select: {
          nameFa: true,
          nameEn: true,
          descriptionFa: true,
          descriptionEn: true,
          imageId: true,
          basePrice: true,
        },
      },
    },
  },
} satisfies Prisma.BranchMenuItemCategorySelect;

@Injectable()
export class PrismaPublicMenuReadRepository implements PublicMenuReadPort {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PublicMenuReadPrismaClient,
  ) {}

  async findVisibleCategories(
    input: FindPublicBranchMenuCategoriesInput,
  ): Promise<readonly PublicBranchMenuCategoryReadModel[]> {
    const where: Prisma.BranchMenuCategoryWhereInput = {
      organizationId: input.organizationId,
      branchId: input.branchId,
      isVisible: true,

      branch: {
        is: {
          status: 'ACTIVE',
          organization: {
            is: {
              status: 'ACTIVE',
            },
          },
        },
      },

      menuCategory: {
        is: {
          status: 'ACTIVE',
        },
      },
    };

    let records;

    try {
      records = await this.prisma.branchMenuCategory.findMany({
        where,
        select: publicBranchMenuCategorySelect,
        orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }

    return records.map((record) =>
      PrismaPublicMenuReadMapper.toCategoryReadModel(record),
    );
  }

  async findVisibleCategoryItemsPage(
    input: FindPublicBranchMenuCategoryItemsPageInput,
  ): Promise<PublicBranchMenuItemsPageReadModel> {
    const where: Prisma.BranchMenuItemCategoryWhereInput = {
      organizationId: input.organizationId,
      branchId: input.branchId,
      branchMenuCategoryId: input.branchMenuCategoryId,

      branchMenuCategory: {
        is: {
          isVisible: true,

          branch: {
            is: {
              status: 'ACTIVE',
              organization: {
                is: {
                  status: 'ACTIVE',
                },
              },
            },
          },

          menuCategory: {
            is: {
              status: 'ACTIVE',
            },
          },
        },
      },

      branchMenuItem: {
        is: {
          status: 'ACTIVE',

          menuItem: {
            is: {
              status: 'ACTIVE',
            },
          },
        },
      },
    };

    let records;
    let totalItems: number;

    try {
      [records, totalItems] = await Promise.all([
        this.prisma.branchMenuItemCategory.findMany({
          where,
          select: publicBranchMenuItemCategorySelect,
          skip: input.offset,
          take: input.limit,
          orderBy: [
            { displayOrder: 'asc' },
            { createdAt: 'asc' },
            { id: 'asc' },
          ],
        }),

        this.prisma.branchMenuItemCategory.count({
          where,
        }),
      ]);
    } catch (error) {
      throw normalizePrismaError(error);
    }

    return {
      items: records.map((record) =>
        PrismaPublicMenuReadMapper.toItemReadModel(record),
      ),
      totalItems,
    };
  }
}
