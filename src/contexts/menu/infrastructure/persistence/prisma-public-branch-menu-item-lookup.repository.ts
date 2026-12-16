import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import {
  resolvePublicBranchMenuItemUnavailableReason,
  type PublicBranchMenuBranchSummary,
  type PublicBranchMenuItemLookup,
  type PublicBranchMenuItemLookupItem,
} from '../../contracts/public-branch-menu-item-lookup.contract.js';

type LookupPrismaClient = Pick<
  Prisma.TransactionClient,
  'branchMenuItem' | 'branch'
>;

const branchMenuItemLookupSelect = {
  id: true,
  organizationId: true,
  branchId: true,
  menuItemId: true,
  priceOverride: true,
  status: true,
  availability: true,

  branch: {
    select: {
      organizationId: true,
      status: true,
      organization: {
        select: {
          status: true,
        },
      },
    },
  },

  menuItem: {
    select: {
      organizationId: true,
      status: true,
      nameFa: true,
      nameEn: true,
      imageId: true,
      basePrice: true,
    },
  },
} satisfies Prisma.BranchMenuItemSelect;

type LookupRecord = Prisma.BranchMenuItemGetPayload<{
  select: typeof branchMenuItemLookupSelect;
}>;

@Injectable()
export class PrismaPublicBranchMenuItemLookupRepository
  implements PublicBranchMenuItemLookup
{
  constructor(
    @Inject(PrismaService)
    private readonly prisma: LookupPrismaClient,
  ) {}

  async findById(
    branchMenuItemId: string,
  ): Promise<PublicBranchMenuItemLookupItem | null> {
    const normalizedId = branchMenuItemId.trim();

    if (!normalizedId) {
      return null;
    }

    let record: LookupRecord | null;

    try {
      record = await this.prisma.branchMenuItem.findUnique({
        where: { id: normalizedId },
        select: branchMenuItemLookupSelect,
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }

    if (!record) {
      return null;
    }

    return this.toLookupItem(record);
  }

  async findByIds(
    branchMenuItemIds: readonly string[],
  ): Promise<readonly PublicBranchMenuItemLookupItem[]> {
    const normalizedIds = [
      ...new Set(
        branchMenuItemIds.map((id) => id.trim()).filter((id) => id.length > 0),
      ),
    ];

    if (normalizedIds.length === 0) {
      return [];
    }

    let records: LookupRecord[];

    try {
      records = await this.prisma.branchMenuItem.findMany({
        where: {
          id: {
            in: normalizedIds,
          },
        },
        select: branchMenuItemLookupSelect,
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }

    return records.map((record) => this.toLookupItem(record));
  }

  async findBranchSummary(
    branchId: string,
  ): Promise<PublicBranchMenuBranchSummary | null> {
    const normalizedBranchId = branchId.trim();

    if (!normalizedBranchId) {
      return null;
    }

    let record;

    try {
      record = await this.prisma.branch.findUnique({
        where: { id: normalizedBranchId },
        select: {
          id: true,
          organizationId: true,
          nameFa: true,
          nameEn: true,
          status: true,
          organization: {
            select: {
              status: true,
            },
          },
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }

    if (!record) {
      return null;
    }

    return {
      branchId: record.id,
      organizationId: record.organizationId,
      nameFa: record.nameFa,
      nameEn: record.nameEn,
      branchStatus: record.status,
      organizationStatus: record.organization.status,
    };
  }

  private toLookupItem(record: LookupRecord): PublicBranchMenuItemLookupItem {
    const basePriceInToman = Number(record.menuItem.basePrice);
    const priceOverrideInToman =
      record.priceOverride === null ? null : Number(record.priceOverride);
    const effectivePriceInToman = Number(
      record.priceOverride ?? record.menuItem.basePrice,
    );

    if (
      !Number.isSafeInteger(basePriceInToman) ||
      basePriceInToman <= 0 ||
      (priceOverrideInToman !== null &&
        (!Number.isSafeInteger(priceOverrideInToman) ||
          priceOverrideInToman <= 0)) ||
      !Number.isSafeInteger(effectivePriceInToman) ||
      effectivePriceInToman <= 0
    ) {
      throw new RangeError(
        `Persisted branch menu item price exceeds safe integer range. ID: ${record.id}`,
      );
    }

    if (
      record.organizationId !== record.branch.organizationId ||
      record.organizationId !== record.menuItem.organizationId
    ) {
      throw new Error(
        `Branch menu item organization relationship is inconsistent. ID: ${record.id}`,
      );
    }

    const unavailableReason = resolvePublicBranchMenuItemUnavailableReason({
      organizationStatus: record.branch.organization.status,
      branchStatus: record.branch.status,
      branchMenuItemStatus: record.status,
      menuItemStatus: record.menuItem.status,
      availability: record.availability,
    });

    return {
      branchMenuItemId: record.id,
      menuItemId: record.menuItemId,
      organizationId: record.organizationId,
      branchId: record.branchId,
      organizationStatus: record.branch.organization.status,
      branchStatus: record.branch.status,
      branchMenuItemStatus: record.status,
      availability: record.availability,
      menuItemStatus: record.menuItem.status,
      isOrderable: unavailableReason === null,
      unavailableReason,
      nameFa: record.menuItem.nameFa,
      nameEn: record.menuItem.nameEn,
      imageId: record.menuItem.imageId,
      basePriceInToman,
      priceOverrideInToman,
      effectivePriceInToman,
    };
  }
}
