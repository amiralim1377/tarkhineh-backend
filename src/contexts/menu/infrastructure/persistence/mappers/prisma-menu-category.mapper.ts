import { MenuCategory } from '../../../domain/entities/menu-category.js';

export interface PrismaMenuCategoryRecord {
  id: string;
  organizationId: string;
  ownerBranchId: string | null;
  nameFa: string;
  nameEn: string | null;
  descriptionFa: string | null;
  descriptionEn: string | null;
  imageId: string | null;
  status: MenuCategory['status'];
  createdAt: Date;
  updatedAt: Date;
}

export class PrismaMenuCategoryMapper {
  static toDomain(record: PrismaMenuCategoryRecord): MenuCategory {
    return MenuCategory.reconstitute({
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
    });
  }

  static toPersistence(category: MenuCategory) {
    return {
      id: category.id,
      organizationId: category.organizationId,
      ownerBranchId: category.ownerBranchId,
      nameFa: category.nameFa,
      nameEn: category.nameEn,
      descriptionFa: category.descriptionFa,
      descriptionEn: category.descriptionEn,
      imageId: category.imageId,
      status: category.status,
      createdAt: category.createdAt,
      updatedAt: category.updatedAt,
    };
  }
}
