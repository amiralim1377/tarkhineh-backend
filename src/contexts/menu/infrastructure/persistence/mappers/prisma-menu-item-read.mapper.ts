import { MenuItemReadModel } from '../../../application/queries/menu-item.read-model.js';

export interface PrismaMenuItemReadRecord {
  id: string;
  organizationId: string;
  ownerBranchId: string | null;
  nameFa: string;
  nameEn: string | null;
  descriptionFa: string | null;
  descriptionEn: string | null;
  imageId: string | null;
  basePrice: bigint;
  status: MenuItemReadModel['status'];
  createdAt: Date;
  updatedAt: Date;
}

export class PrismaMenuItemReadMapper {
  static toReadModel(record: PrismaMenuItemReadRecord): MenuItemReadModel {
    const basePriceInToman = Number(record.basePrice);

    if (!Number.isSafeInteger(basePriceInToman)) {
      throw new RangeError(
        `Persisted menu item price exceeds the safe integer range. ID: ${record.id}`,
      );
    }

    return {
      id: record.id,
      organizationId: record.organizationId,
      ownerBranchId: record.ownerBranchId,
      nameFa: record.nameFa,
      nameEn: record.nameEn,
      descriptionFa: record.descriptionFa,
      descriptionEn: record.descriptionEn,
      imageId: record.imageId,
      basePriceInToman,
      status: record.status,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }
}
