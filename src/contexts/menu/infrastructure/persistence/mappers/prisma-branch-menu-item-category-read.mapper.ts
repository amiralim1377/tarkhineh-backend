import type { BranchMenuItemCategoryReadModel } from '../../../application/queries/branch-menu-item-category.read-model.js';

import {
  PrismaBranchMenuItemReadMapper,
  type PrismaBranchMenuItemReadRecord,
} from './prisma-branch-menu-item-read.mapper.js';

export interface PrismaBranchMenuItemCategoryReadRecord {
  id: string;
  organizationId: string;
  branchId: string;
  branchMenuItemId: string;
  branchMenuCategoryId: string;
  displayOrder: number;
  createdAt: Date;
  updatedAt: Date;

  branchMenuItem: PrismaBranchMenuItemReadRecord;
}

export class PrismaBranchMenuItemCategoryReadMapper {
  static toReadModel(
    record: PrismaBranchMenuItemCategoryReadRecord,
  ): BranchMenuItemCategoryReadModel {
    return {
      id: record.id,
      organizationId: record.organizationId,
      branchId: record.branchId,
      branchMenuItemId: record.branchMenuItemId,
      branchMenuCategoryId: record.branchMenuCategoryId,
      displayOrder: record.displayOrder,

      branchMenuItem: PrismaBranchMenuItemReadMapper.toReadModel(
        record.branchMenuItem,
      ),

      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }
}
