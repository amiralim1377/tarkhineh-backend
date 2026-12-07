import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';

import type { BranchMenuItemCategoryPort } from '../../application/ports/branch-menu-item-category.port.js';
import type { BranchMenuItemCategory } from '../../domain/entities/branch-menu-item-category.js';

import { BranchMenuItemCategoryAlreadyAssignedDomainError } from '../../domain/errors/branch-menu-item-category-already-assigned.domain-error.js';

import { PrismaBranchMenuItemCategoryMapper } from './mappers/prisma-branch-menu-item-category.mapper.js';

type BranchMenuItemCategoryPrismaClient = Pick<
  Prisma.TransactionClient,
  'branchMenuItemCategory'
>;

@Injectable()
export class PrismaBranchMenuItemCategoryRepository implements BranchMenuItemCategoryPort {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: BranchMenuItemCategoryPrismaClient,
  ) {}

  async findById(
    organizationId: string,
    branchId: string,
    branchMenuItemCategoryId: string,
  ): Promise<BranchMenuItemCategory | null> {
    let assignmentRecord;

    try {
      assignmentRecord = await this.prisma.branchMenuItemCategory.findFirst({
        where: {
          id: branchMenuItemCategoryId,
          organizationId,
          branchId,
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }

    if (!assignmentRecord) {
      return null;
    }

    return PrismaBranchMenuItemCategoryMapper.toDomain(assignmentRecord);
  }

  async findByBranchMenuItemAndBranchMenuCategory(
    organizationId: string,
    branchId: string,
    branchMenuItemId: string,
    branchMenuCategoryId: string,
  ): Promise<BranchMenuItemCategory | null> {
    let assignmentRecord;

    try {
      assignmentRecord = await this.prisma.branchMenuItemCategory.findFirst({
        where: {
          organizationId,
          branchId,
          branchMenuItemId,
          branchMenuCategoryId,
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }

    if (!assignmentRecord) {
      return null;
    }

    return PrismaBranchMenuItemCategoryMapper.toDomain(assignmentRecord);
  }

  async save(assignment: BranchMenuItemCategory): Promise<void> {
    const data = PrismaBranchMenuItemCategoryMapper.toPersistence(assignment);

    try {
      await this.prisma.branchMenuItemCategory.create({
        data,
      });
    } catch (error) {
      // 1. Handle duplicate branch menu item category assignment.
      if (this.isBranchMenuItemCategoryUniqueConstraintViolation(error)) {
        throw new BranchMenuItemCategoryAlreadyAssignedDomainError(
          assignment.branchId,
          assignment.branchMenuItemId,
          assignment.branchMenuCategoryId,
        );
      }

      // 2. Normalize other Prisma errors.
      throw normalizePrismaError(error);
    }
  }

  async update(assignment: BranchMenuItemCategory): Promise<void> {
    const data = PrismaBranchMenuItemCategoryMapper.toPersistence(assignment);

    try {
      await this.prisma.branchMenuItemCategory.update({
        where: {
          id: assignment.id,
          organizationId: assignment.organizationId,
          branchId: assignment.branchId,
        },
        data: {
          displayOrder: data.displayOrder,
          updatedAt: data.updatedAt,
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async delete(
    organizationId: string,
    branchId: string,
    branchMenuItemCategoryId: string,
  ): Promise<void> {
    try {
      await this.prisma.branchMenuItemCategory.delete({
        where: {
          id: branchMenuItemCategoryId,
          organizationId,
          branchId,
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  private isBranchMenuItemCategoryUniqueConstraintViolation(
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
        fields.includes('branchmenuitemid') &&
        fields.includes('branchmenucategoryid')
      );
    }

    if (typeof target === 'string') {
      const normalizedTarget = target.toLowerCase();

      return (
        normalizedTarget.includes('branchmenuitemid') &&
        normalizedTarget.includes('branchmenucategoryid')
      );
    }

    return false;
  }
}
