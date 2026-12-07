import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import type { BranchMenuItemReadPort } from '../../application/ports/branch-menu-item-read.port.js';
import type {
  FindBranchMenuItemByIdInput,
  FindBranchMenuItemsPageInput,
} from '../../application/ports/branch-menu-item-read.port.js';
import type { BranchMenuItemReadModel } from '../../application/queries/branch-menu-item.read-model.js';
import { PrismaBranchMenuItemReadMapper } from './mappers/prisma-branch-menu-item-read.mapper.js';

// 1. Restrict Prisma access to the required model.
type BranchMenuItemReadPrismaClient = Pick<
  Prisma.TransactionClient,
  'branchMenuItem'
>;

// 2. Define the fields required by the read model.
const BRANCH_MENU_ITEM_READ_SELECT = {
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
} satisfies Prisma.BranchMenuItemSelect;

@Injectable()
export class PrismaBranchMenuItemReadRepository implements BranchMenuItemReadPort {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: BranchMenuItemReadPrismaClient,
  ) {}

  // 3. Find one branch menu item assignment.
  async findById(
    input: FindBranchMenuItemByIdInput,
  ): Promise<BranchMenuItemReadModel | null> {
    let record;

    try {
      record = await this.prisma.branchMenuItem.findUnique({
        where: {
          id_branchId_organizationId: {
            id: input.branchMenuItemId,
            branchId: input.branchId,
            organizationId: input.organizationId,
          },
        },
        select: BRANCH_MENU_ITEM_READ_SELECT,
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }

    if (!record) {
      return null;
    }

    return PrismaBranchMenuItemReadMapper.toReadModel(record);
  }

  // 4. Find a paginated list of branch menu item assignments.
  async findPage(input: FindBranchMenuItemsPageInput): Promise<{
    readonly items: readonly BranchMenuItemReadModel[];
    readonly totalItems: number;
  }> {
    const normalizedSearch = input.search?.trim();

    // 5. Build the database filters.
    const where: Prisma.BranchMenuItemWhereInput = {
      organizationId: input.organizationId,
      branchId: input.branchId,

      ...(input.status !== undefined && {
        status: input.status,
      }),

      ...(input.availability !== undefined && {
        availability: input.availability,
      }),

      ...(normalizedSearch && {
        menuItem: {
          is: {
            OR: [
              {
                nameFa: {
                  contains: normalizedSearch,
                  mode: 'insensitive',
                },
              },
              {
                nameEn: {
                  contains: normalizedSearch,
                  mode: 'insensitive',
                },
              },
            ],
          },
        },
      }),
    };

    let records;
    let totalItems: number;

    try {
      // 6. Fetch the page and total count.
      [records, totalItems] = await Promise.all([
        this.prisma.branchMenuItem.findMany({
          where,
          select: BRANCH_MENU_ITEM_READ_SELECT,
          skip: input.offset,
          take: input.limit,
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        }),

        this.prisma.branchMenuItem.count({
          where,
        }),
      ]);
    } catch (error) {
      throw normalizePrismaError(error);
    }

    // 7. Convert database records into read models.
    return {
      items: records.map((record) =>
        PrismaBranchMenuItemReadMapper.toReadModel(record),
      ),
      totalItems,
    };
  }
}
