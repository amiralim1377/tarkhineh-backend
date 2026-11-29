import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import type { BranchMenuCategoryPort } from '../../application/ports/branch-menu-category.port.js';
import type { BranchMenuCategory } from '../../domain/entities/branch-menu-category.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { PrismaBranchMenuCategoryMapper } from './mappers/prisma-branch-menu-category.mapper.js';

type BranchMenuCategoryPrismaClient = Pick<
  Prisma.TransactionClient,
  'branchMenuCategory'
>;

@Injectable()
export class PrismaBranchMenuCategoryRepository implements BranchMenuCategoryPort {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: BranchMenuCategoryPrismaClient,
  ) {}

  async findById(
    organizationId: string,
    branchId: string,
    branchMenuCategoryId: string,
  ): Promise<BranchMenuCategory | null> {
    let branchMenuCategoryRecord;

    try {
      branchMenuCategoryRecord = await this.prisma.branchMenuCategory.findFirst(
        {
          where: {
            id: branchMenuCategoryId,
            organizationId,
            branchId,
          },
        },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        throw error;
      }

      throw normalizePrismaError(error);
    }

    if (!branchMenuCategoryRecord) {
      return null;
    }

    return PrismaBranchMenuCategoryMapper.toDomain(branchMenuCategoryRecord);
  }

  async findByBranchAndMenuCategory(
    organizationId: string,
    branchId: string,
    menuCategoryId: string,
  ): Promise<BranchMenuCategory | null> {
    let branchMenuCategoryRecord;

    try {
      branchMenuCategoryRecord = await this.prisma.branchMenuCategory.findFirst(
        {
          where: {
            organizationId,
            branchId,
            menuCategoryId,
          },
        },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        throw error;
      }

      throw normalizePrismaError(error);
    }

    if (!branchMenuCategoryRecord) {
      return null;
    }

    return PrismaBranchMenuCategoryMapper.toDomain(branchMenuCategoryRecord);
  }

  async save(branchMenuCategory: BranchMenuCategory): Promise<void> {
    const data =
      PrismaBranchMenuCategoryMapper.toPersistence(branchMenuCategory);

    try {
      await this.prisma.branchMenuCategory.create({
        data,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        throw error;
      }

      throw normalizePrismaError(error);
    }
  }

  async update(branchMenuCategory: BranchMenuCategory): Promise<void> {
    const data =
      PrismaBranchMenuCategoryMapper.toPersistence(branchMenuCategory);

    try {
      await this.prisma.branchMenuCategory.update({
        where: {
          id_branchId_organizationId: {
            id: branchMenuCategory.id,
            branchId: branchMenuCategory.branchId,
            organizationId: branchMenuCategory.organizationId,
          },
        },
        data: {
          isVisible: data.isVisible,
          displayOrder: data.displayOrder,
          updatedAt: data.updatedAt,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        throw error;
      }

      throw normalizePrismaError(error);
    }
  }

  async delete(
    organizationId: string,
    branchId: string,
    branchMenuCategoryId: string,
  ): Promise<void> {
    try {
      await this.prisma.branchMenuCategory.delete({
        where: {
          id_branchId_organizationId: {
            id: branchMenuCategoryId,
            branchId,
            organizationId,
          },
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        throw error;
      }

      throw normalizePrismaError(error);
    }
  }
}
