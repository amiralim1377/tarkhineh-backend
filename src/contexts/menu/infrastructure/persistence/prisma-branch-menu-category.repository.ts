import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import type { BranchMenuCategoryPort } from '../../application/ports/branch-menu-category.port.js';
import type { BranchMenuCategory } from '../../domain/entities/branch-menu-category.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { PrismaBranchMenuCategoryMapper } from './mappers/prisma-branch-menu-category.mapper.js';
import { BranchMenuCategoryAlreadyAssignedDomainError } from '../../domain/errors/branch-menu-category-already-assigned.error.js';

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
      // 1. Handle duplicate branch menu category assignment.
      if (this.isBranchMenuCategoryUniqueConstraintViolation(error)) {
        throw new BranchMenuCategoryAlreadyAssignedDomainError(
          branchMenuCategory.branchId,
          branchMenuCategory.menuCategoryId,
        );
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

  private isBranchMenuCategoryUniqueConstraintViolation(
    error: unknown,
  ): boolean {
    if (
      !(error instanceof Prisma.PrismaClientKnownRequestError) ||
      error.code !== 'P2002'
    ) {
      return false;
    }

    const target = error.meta?.target;

    if (Array.isArray(target)) {
      const fields = target.map((field) => String(field).toLowerCase());

      return (
        fields.length === 2 &&
        fields.includes('branchid') &&
        fields.includes('menucategoryid')
      );
    }

    if (typeof target === 'string') {
      const normalizedTarget = target.toLowerCase();

      return (
        normalizedTarget.includes('branchid') &&
        normalizedTarget.includes('menucategoryid')
      );
    }

    return false;
  }
}
