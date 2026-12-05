import type { BranchMenuCategoryReadModel } from '../../../application/queries/branch-menu-category.read-model.js';

export interface PrismaBranchMenuCategoryReadRecord {
  id: string;
  organizationId: string;
  branchId: string;
  menuCategoryId: string;
  isVisible: boolean;
  displayOrder: number;
  createdAt: Date;
  updatedAt: Date;

  menuCategory: {
    nameFa: string;
    nameEn: string | null;
    descriptionFa: string | null;
    descriptionEn: string | null;
    imageId: string | null;
    status: BranchMenuCategoryReadModel['category']['status'];
  };
}

export class PrismaBranchMenuCategoryReadMapper {
  static toReadModel(
    record: PrismaBranchMenuCategoryReadRecord,
  ): BranchMenuCategoryReadModel {
    return {
      id: record.id,
      organizationId: record.organizationId,
      branchId: record.branchId,
      menuCategoryId: record.menuCategoryId,
      isVisible: record.isVisible,
      displayOrder: record.displayOrder,

      category: {
        nameFa: record.menuCategory.nameFa,
        nameEn: record.menuCategory.nameEn,
        descriptionFa: record.menuCategory.descriptionFa,
        descriptionEn: record.menuCategory.descriptionEn,
        imageId: record.menuCategory.imageId,
        status: record.menuCategory.status,
      },

      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }
}
