import type { MenuCategoryStatus } from '../../domain/types/menu-category-status.js';

export interface MenuCategoryReadModel {
  readonly id: string;
  readonly organizationId: string;
  readonly ownerBranchId: string | null;

  readonly nameFa: string;
  readonly nameEn: string | null;

  readonly descriptionFa: string | null;
  readonly descriptionEn: string | null;

  readonly imageId: string | null;

  readonly status: MenuCategoryStatus;

  readonly createdAt: Date;
  readonly updatedAt: Date;
}
