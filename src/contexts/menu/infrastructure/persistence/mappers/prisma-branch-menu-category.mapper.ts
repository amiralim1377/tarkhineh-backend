import { BranchMenuCategory } from '../../../domain/entities/branch-menu-category.js';

export interface PrismaBranchMenuCategoryRecord {
  id: string;
  organizationId: string;
  branchId: string;
  menuCategoryId: string;
  isVisible: boolean;
  displayOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

export class PrismaBranchMenuCategoryMapper {
  static toDomain(record: PrismaBranchMenuCategoryRecord): BranchMenuCategory {
    return BranchMenuCategory.reconstitute({
      id: record.id,
      organizationId: record.organizationId,
      branchId: record.branchId,
      menuCategoryId: record.menuCategoryId,
      isVisible: record.isVisible,
      displayOrder: record.displayOrder,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });
  }

  static toPersistence(branchMenuCategory: BranchMenuCategory) {
    return {
      id: branchMenuCategory.id,
      organizationId: branchMenuCategory.organizationId,
      branchId: branchMenuCategory.branchId,
      menuCategoryId: branchMenuCategory.menuCategoryId,
      isVisible: branchMenuCategory.isVisible,
      displayOrder: branchMenuCategory.displayOrder,
      createdAt: branchMenuCategory.createdAt,
      updatedAt: branchMenuCategory.updatedAt,
    };
  }
}
