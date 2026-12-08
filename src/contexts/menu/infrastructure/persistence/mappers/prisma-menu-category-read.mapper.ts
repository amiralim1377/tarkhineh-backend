import type { MenuCategoryReadModel } from '../../../application/queries/menu-category.read-model.js';

export interface PrismaMenuCategoryReadRecord {
  id: string;
  organizationId: string;
  ownerBranchId: string | null;
  nameFa: string;
  nameEn: string | null;
  descriptionFa: string | null;
  descriptionEn: string | null;
  imageId: string | null;
  status: MenuCategoryReadModel['status'];
  createdAt: Date;
  updatedAt: Date;
}

export class PrismaMenuCategoryReadMapper {
  static toReadModel(
    record: PrismaMenuCategoryReadRecord,
  ): MenuCategoryReadModel {
    return {
      id: record.id,
      organizationId: record.organizationId,
      ownerBranchId: record.ownerBranchId,
      nameFa: record.nameFa,
      nameEn: record.nameEn,
      descriptionFa: record.descriptionFa,
      descriptionEn: record.descriptionEn,
      imageId: record.imageId,
      status: record.status,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }
}
