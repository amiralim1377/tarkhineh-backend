import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import type {
  PromotionMenuTargetBranchItemCategoryInfo,
  PromotionMenuTargetLookup,
  PromotionMenuTargetValidationBranchMenuCategory,
  PromotionMenuTargetValidationBranchMenuItem,
  PromotionMenuTargetValidationMenuCategory,
  PromotionMenuTargetValidationMenuItem,
} from '../../contracts/promotion-menu-target-lookup.contract.js';

type LookupPrismaClient = Pick<
  Prisma.TransactionClient,
  'branchMenuItem' | 'menuItem' | 'menuCategory' | 'branchMenuCategory'
>;

@Injectable()
export class PrismaPromotionMenuTargetLookupRepository
  implements PromotionMenuTargetLookup
{
  constructor(
    @Inject(PrismaService)
    private readonly prisma: LookupPrismaClient,
  ) {}

  async findBranchMenuItemCategories(
    branchId: string,
    branchMenuItemIds: readonly string[],
  ): Promise<readonly PromotionMenuTargetBranchItemCategoryInfo[]> {
    const normalizedBranchId = branchId.trim();
    const normalizedIds = [
      ...new Set(branchMenuItemIds.map((id) => id.trim()).filter(Boolean)),
    ];

    if (!normalizedBranchId || normalizedIds.length === 0) {
      return [];
    }

    try {
      const records = await this.prisma.branchMenuItem.findMany({
        where: {
          branchId: normalizedBranchId,
          id: { in: normalizedIds },
        },
        select: {
          id: true,
          menuItemId: true,
          organizationId: true,
          branchId: true,
          categoryAssignments: {
            where: {
              branchId: normalizedBranchId,
              branchMenuCategory: {
                isVisible: true,
                menuCategory: {
                  status: 'ACTIVE',
                },
              },
            },
            select: {
              branchMenuCategoryId: true,
              branchMenuCategory: {
                select: {
                  menuCategoryId: true,
                },
              },
            },
          },
        },
      });

      return records.map((record) => {
        const branchMenuCategoryIds = [
          ...new Set(
            record.categoryAssignments.map((a) => a.branchMenuCategoryId),
          ),
        ];
        const menuCategoryIds = [
          ...new Set(
            record.categoryAssignments.map(
              (a) => a.branchMenuCategory.menuCategoryId,
            ),
          ),
        ];

        return {
          branchMenuItemId: record.id,
          menuItemId: record.menuItemId,
          organizationId: record.organizationId,
          branchId: record.branchId,
          branchMenuCategoryIds,
          menuCategoryIds,
        };
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findMenuItemsByIds(
    organizationId: string,
    ids: readonly string[],
  ): Promise<readonly PromotionMenuTargetValidationMenuItem[]> {
    const normalizedOrgId = organizationId.trim();
    const normalizedIds = [
      ...new Set(ids.map((id) => id.trim()).filter(Boolean)),
    ];

    if (!normalizedOrgId || normalizedIds.length === 0) {
      return [];
    }

    try {
      return await this.prisma.menuItem.findMany({
        where: {
          organizationId: normalizedOrgId,
          id: { in: normalizedIds },
        },
        select: {
          id: true,
          organizationId: true,
          ownerBranchId: true,
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findBranchMenuItemsByIds(
    organizationId: string,
    ids: readonly string[],
  ): Promise<readonly PromotionMenuTargetValidationBranchMenuItem[]> {
    const normalizedOrgId = organizationId.trim();
    const normalizedIds = [
      ...new Set(ids.map((id) => id.trim()).filter(Boolean)),
    ];

    if (!normalizedOrgId || normalizedIds.length === 0) {
      return [];
    }

    try {
      return await this.prisma.branchMenuItem.findMany({
        where: {
          organizationId: normalizedOrgId,
          id: { in: normalizedIds },
        },
        select: {
          id: true,
          organizationId: true,
          branchId: true,
          menuItemId: true,
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findMenuCategoriesByIds(
    organizationId: string,
    ids: readonly string[],
  ): Promise<readonly PromotionMenuTargetValidationMenuCategory[]> {
    const normalizedOrgId = organizationId.trim();
    const normalizedIds = [
      ...new Set(ids.map((id) => id.trim()).filter(Boolean)),
    ];

    if (!normalizedOrgId || normalizedIds.length === 0) {
      return [];
    }

    try {
      return await this.prisma.menuCategory.findMany({
        where: {
          organizationId: normalizedOrgId,
          id: { in: normalizedIds },
        },
        select: {
          id: true,
          organizationId: true,
          ownerBranchId: true,
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findBranchMenuCategoriesByIds(
    organizationId: string,
    ids: readonly string[],
  ): Promise<readonly PromotionMenuTargetValidationBranchMenuCategory[]> {
    const normalizedOrgId = organizationId.trim();
    const normalizedIds = [
      ...new Set(ids.map((id) => id.trim()).filter(Boolean)),
    ];

    if (!normalizedOrgId || normalizedIds.length === 0) {
      return [];
    }

    try {
      return await this.prisma.branchMenuCategory.findMany({
        where: {
          organizationId: normalizedOrgId,
          id: { in: normalizedIds },
        },
        select: {
          id: true,
          organizationId: true,
          branchId: true,
          menuCategoryId: true,
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }
}
