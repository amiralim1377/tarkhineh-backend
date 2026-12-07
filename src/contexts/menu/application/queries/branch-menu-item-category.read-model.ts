import type { BranchMenuItemReadModel } from './branch-menu-item.read-model.js';

export interface BranchMenuItemCategoryReadModel {
  // Branch menu item category assignment.
  readonly id: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchMenuItemId: string;
  readonly branchMenuCategoryId: string;
  readonly displayOrder: number;

  // Assigned branch menu item details.
  readonly branchMenuItem: BranchMenuItemReadModel;

  readonly createdAt: Date;
  readonly updatedAt: Date;
}
