import type {
  PublicBranchMenuCategoryReadModel,
  PublicBranchMenuItemReadModel,
} from '../../../application/queries/public-menu.read-model.js';

export interface PrismaPublicBranchMenuCategoryRecord {
  id: string;
  menuCategoryId: string;
  displayOrder: number;

  menuCategory: {
    nameFa: string;
    nameEn: string | null;
    descriptionFa: string | null;
    descriptionEn: string | null;
    imageId: string | null;
  };
}

export interface PrismaPublicBranchMenuItemRecord {
  displayOrder: number;

  branchMenuItem: {
    id: string;
    menuItemId: string;
    priceOverride: bigint | null;
    availability: PublicBranchMenuItemReadModel['availability'];

    menuItem: {
      nameFa: string;
      nameEn: string | null;
      descriptionFa: string | null;
      descriptionEn: string | null;
      imageId: string | null;
      basePrice: bigint;
    };
  };
}

export class PrismaPublicMenuReadMapper {
  static toCategoryReadModel(
    record: PrismaPublicBranchMenuCategoryRecord,
  ): PublicBranchMenuCategoryReadModel {
    return {
      branchMenuCategoryId: record.id,
      menuCategoryId: record.menuCategoryId,

      nameFa: record.menuCategory.nameFa,
      nameEn: record.menuCategory.nameEn,

      descriptionFa: record.menuCategory.descriptionFa,
      descriptionEn: record.menuCategory.descriptionEn,

      imageId: record.menuCategory.imageId,

      displayOrder: record.displayOrder,
    };
  }

  static toItemReadModel(
    record: PrismaPublicBranchMenuItemRecord,
  ): PublicBranchMenuItemReadModel {
    const effectivePrice = Number(
      record.branchMenuItem.priceOverride ??
        record.branchMenuItem.menuItem.basePrice,
    );

    if (!Number.isSafeInteger(effectivePrice) || effectivePrice <= 0) {
      throw new RangeError(
        `Persisted public menu item price exceeds the safe integer range. ID: ${record.branchMenuItem.id}`,
      );
    }

    return {
      branchMenuItemId: record.branchMenuItem.id,
      menuItemId: record.branchMenuItem.menuItemId,

      nameFa: record.branchMenuItem.menuItem.nameFa,
      nameEn: record.branchMenuItem.menuItem.nameEn,

      descriptionFa: record.branchMenuItem.menuItem.descriptionFa,
      descriptionEn: record.branchMenuItem.menuItem.descriptionEn,

      imageId: record.branchMenuItem.menuItem.imageId,

      priceInToman: effectivePrice,

      availability: record.branchMenuItem.availability,

      displayOrder: record.displayOrder,
    };
  }
}
