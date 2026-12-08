import { BranchMenuItemCategory } from '../../../domain/entities/branch-menu-item-category.js';

export interface PrismaBranchMenuItemCategoryRecord {
  id: string;
  organizationId: string;
  branchId: string;
  branchMenuItemId: string;
  branchMenuCategoryId: string;
  displayOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

export class PrismaBranchMenuItemCategoryMapper {
  static toDomain(
    record: PrismaBranchMenuItemCategoryRecord,
  ): BranchMenuItemCategory {
    return BranchMenuItemCategory.reconstitute({
      id: record.id,
      organizationId: record.organizationId,
      branchId: record.branchId,
      branchMenuItemId: record.branchMenuItemId,
      branchMenuCategoryId: record.branchMenuCategoryId,
      displayOrder: record.displayOrder,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });
  }

  static toPersistence(assignment: BranchMenuItemCategory) {
    return {
      id: assignment.id,
      organizationId: assignment.organizationId,
      branchId: assignment.branchId,
      branchMenuItemId: assignment.branchMenuItemId,
      branchMenuCategoryId: assignment.branchMenuCategoryId,
      displayOrder: assignment.displayOrder,
      createdAt: assignment.createdAt,
      updatedAt: assignment.updatedAt,
    };
  }
}
