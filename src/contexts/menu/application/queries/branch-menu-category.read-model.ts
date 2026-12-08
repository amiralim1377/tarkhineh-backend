import { MenuCategoryStatus } from '../../domain/types/menu-category-status.js';

export interface BranchMenuCategoryReadModel {
  readonly id: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly menuCategoryId: string;

  readonly isVisible: boolean;
  readonly displayOrder: number;

  readonly category: {
    readonly nameFa: string;
    readonly nameEn: string | null;
    readonly descriptionFa: string | null;
    readonly descriptionEn: string | null;
    readonly imageId: string | null;
    readonly status: MenuCategoryStatus;
  };

  readonly createdAt: Date;
  readonly updatedAt: Date;
}
