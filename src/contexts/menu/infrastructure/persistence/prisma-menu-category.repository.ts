import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import type { MenuCategoryPort } from '../../application/ports/menu-category.port.js';
import { MenuCategory } from '../../domain/entities/menu-category.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { PrismaMenuCategoryMapper } from './mappers/prisma-menu-category.mapper.js';

type MenuCategoryPrismaClient = Pick<Prisma.TransactionClient, 'menuCategory'>;

@Injectable()
export class PrismaMenuCategoryRepository implements MenuCategoryPort {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: MenuCategoryPrismaClient,
  ) {}

  async findById(
    organizationId: string,
    categoryId: string,
  ): Promise<MenuCategory | null> {
    let categoryRecord;

    try {
      categoryRecord = await this.prisma.menuCategory.findUnique({
        where: {
          id_organizationId: {
            id: categoryId,
            organizationId,
          },
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }

    if (!categoryRecord) {
      return null;
    }

    return PrismaMenuCategoryMapper.toDomain(categoryRecord);
  }

  async findByIds(
    organizationId: string,
    categoryIds: readonly string[],
  ): Promise<MenuCategory[]> {
    if (categoryIds.length === 0) {
      return [];
    }

    let categoryRecords;

    try {
      categoryRecords = await this.prisma.menuCategory.findMany({
        where: {
          organizationId,
          id: {
            in: [...categoryIds],
          },
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }

    return categoryRecords.map((category) =>
      PrismaMenuCategoryMapper.toDomain(category),
    );
  }

  async save(category: MenuCategory): Promise<void> {
    const data = PrismaMenuCategoryMapper.toPersistence(category);

    try {
      await this.prisma.menuCategory.create({
        data,
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async update(category: MenuCategory): Promise<void> {
    const data = PrismaMenuCategoryMapper.toPersistence(category);

    try {
      await this.prisma.menuCategory.update({
        where: {
          id_organizationId: {
            id: category.id,
            organizationId: category.organizationId,
          },
        },
        data: {
          nameFa: data.nameFa,
          nameEn: data.nameEn,
          descriptionFa: data.descriptionFa,
          descriptionEn: data.descriptionEn,
          imageId: data.imageId,
          status: data.status,
          updatedAt: data.updatedAt,
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }
}
