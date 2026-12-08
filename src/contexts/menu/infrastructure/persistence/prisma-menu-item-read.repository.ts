import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import type {
  MenuItemReadPort,
  FindMenuItemByIdInput,
  FindMenuItemsPageInput,
  MenuItemReadPage,
} from '../../application/ports/menu-item-read.port.js';
import { PrismaMenuItemReadMapper } from './mappers/prisma-menu-item-read.mapper.js';

type MenuItemReadPrismaClient = Pick<Prisma.TransactionClient, 'menuItem'>;

const menuItemReadSelect = {
  id: true,
  organizationId: true,
  ownerBranchId: true,
  nameFa: true,
  nameEn: true,
  descriptionFa: true,
  descriptionEn: true,
  imageId: true,
  basePrice: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.MenuItemSelect;

@Injectable()
export class PrismaMenuItemReadRepository implements MenuItemReadPort {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: MenuItemReadPrismaClient,
  ) {}

  async findById(input: FindMenuItemByIdInput) {
    let menuItemRecord;

    try {
      menuItemRecord = await this.prisma.menuItem.findUnique({
        where: {
          id_organizationId: {
            id: input.menuItemId,
            organizationId: input.organizationId,
          },
        },
        select: menuItemReadSelect,
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }

    if (!menuItemRecord) {
      return null;
    }

    return PrismaMenuItemReadMapper.toReadModel(menuItemRecord);
  }

  async findPage(input: FindMenuItemsPageInput): Promise<MenuItemReadPage> {
    const search = input.search?.trim();

    const where: Prisma.MenuItemWhereInput = {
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
      const [menuItemRecords, totalItems] = await Promise.all([
        this.prisma.menuItem.findMany({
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
          select: menuItemReadSelect,
        }),

        this.prisma.menuItem.count({
          where,
        }),
      ]);

      return {
        items: menuItemRecords.map((record) =>
          PrismaMenuItemReadMapper.toReadModel(record),
        ),
        totalItems,
      };
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }
}
