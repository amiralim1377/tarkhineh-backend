import type { MenuItemStatus } from '../../domain/types/menu-item-status.js';

export interface MenuItemReadModel {
  readonly id: string;
  readonly organizationId: string;
  readonly ownerBranchId: string | null;

  readonly nameFa: string;
  readonly nameEn: string | null;

  readonly descriptionFa: string | null;
  readonly descriptionEn: string | null;

  readonly imageId: string | null;

  readonly basePriceInToman: number;
  readonly status: MenuItemStatus;

  readonly createdAt: Date;
  readonly updatedAt: Date;
}
