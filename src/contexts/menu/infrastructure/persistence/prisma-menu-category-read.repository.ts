import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import type {
  MenuCategoryReadPort,
  FindMenuCategoryByIdInput,
  FindMenuCategoriesPageInput,
  MenuCategoryReadPage,
} from '../../application/ports/menu-category-read.port.js';
import { PrismaMenuCategoryReadMapper } from './mappers/prisma-menu-category-read.mapper.js';
import type { MenuCategoryReadModel } from '../../application/queries/menu-category.read-model.js';

type MenuCategoryReadPrismaClient = Pick<
  Prisma.TransactionClient,
  'menuCategory'
>;

const menuCategoryReadSelect = {
  id: true,
  organizationId: true,
  ownerBranchId: true,
  nameFa: true,
  nameEn: true,
  descriptionFa: true,
  descriptionEn: true,
  imageId: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.MenuCategorySelect;

@Injectable()
export class PrismaMenuCategoryReadRepository implements MenuCategoryReadPort {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: MenuCategoryReadPrismaClient,
  ) {}

  async findById(
    input: FindMenuCategoryByIdInput,
  ): Promise<MenuCategoryReadModel | null> {
    let categoryRecord;

    try {
      categoryRecord = await this.prisma.menuCategory.findUnique({
        where: {
          id_organizationId: {
            id: input.menuCategoryId,
            organizationId: input.organizationId,
          },
        },
        select: menuCategoryReadSelect,
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }

    if (!categoryRecord) {
      return null;
    }

    return PrismaMenuCategoryReadMapper.toReadModel(categoryRecord);
  }

  async findPage(
    input: FindMenuCategoriesPageInput,
  ): Promise<MenuCategoryReadPage> {
    const search = input.search?.trim();

    const where: Prisma.MenuCategoryWhereInput = {
      organizationId: input.organizationId,

      ...(input.ownerBranchId === undefined
        ? {}
        : {
            ownerBranchId: input.ownerBranchId,
          }),

      ...(input.status === undefined
        ? {}
        : {
            status: input.status,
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

    try {
      const [categoryRecords, totalItems] = await Promise.all([
        this.prisma.menuCategory.findMany({
          where,
          skip: input.offset,
          take: input.limit,
          orderBy: [
            {
              createdAt: 'desc',
            },
            {
              id: 'desc',
            },
          ],

          select: menuCategoryReadSelect,
        }),
        this.prisma.menuCategory.count({
          where,
        }),
      ]);

      return {
        items: categoryRecords.map((record) =>
          PrismaMenuCategoryReadMapper.toReadModel(record),
        ),
        totalItems,
      };
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }
}
