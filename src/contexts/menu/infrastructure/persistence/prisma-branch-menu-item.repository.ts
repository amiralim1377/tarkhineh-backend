import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import type { BranchMenuItemPort } from '../../application/ports/branch-menu-item.port.js';
import { BranchMenuItem } from '../../domain/entities/branch-menu-item.js';
import { BranchMenuItemAlreadyAssignedDomainError } from '../../domain/errors/branch-menu-item-already-assigned.domain-error.js';
import { PrismaBranchMenuItemMapper } from './mappers/prisma-branch-menu-item.mapper.js';

type BranchMenuItemPrismaClient = Pick<
  Prisma.TransactionClient,
  'branchMenuItem'
>;

@Injectable()
export class PrismaBranchMenuItemRepository implements BranchMenuItemPort {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: BranchMenuItemPrismaClient,
  ) {}

  async findById(
    organizationId: string,
    branchId: string,
    branchMenuItemId: string,
  ): Promise<BranchMenuItem | null> {
    let branchMenuItemRecord;

    try {
      branchMenuItemRecord = await this.prisma.branchMenuItem.findFirst({
        where: {
          id: branchMenuItemId,
          organizationId,
          branchId,
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }

    if (!branchMenuItemRecord) {
      return null;
    }

    return PrismaBranchMenuItemMapper.toDomain(branchMenuItemRecord);
  }

  async findByBranchAndMenuItem(
    organizationId: string,
    branchId: string,
    menuItemId: string,
  ): Promise<BranchMenuItem | null> {
    let branchMenuItemRecord;

    try {
      branchMenuItemRecord = await this.prisma.branchMenuItem.findFirst({
        where: {
          organizationId,
          branchId,
          menuItemId,
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }

    if (!branchMenuItemRecord) {
      return null;
    }

    return PrismaBranchMenuItemMapper.toDomain(branchMenuItemRecord);
  }

  async save(branchMenuItem: BranchMenuItem): Promise<void> {
    const data = PrismaBranchMenuItemMapper.toPersistence(branchMenuItem);

    try {
      await this.prisma.branchMenuItem.create({
        data,
      });
    } catch (error) {
      // 1. Handle duplicate assignment.
      if (this.isBranchMenuItemUniqueConstraintViolation(error)) {
        throw new BranchMenuItemAlreadyAssignedDomainError(
          branchMenuItem.organizationId,
          branchMenuItem.branchId,
          branchMenuItem.menuItemId,
        );
      }

      // 2. Normalize other Prisma errors.
      throw normalizePrismaError(error);
    }
  }

  async update(branchMenuItem: BranchMenuItem): Promise<void> {
    const data = PrismaBranchMenuItemMapper.toPersistence(branchMenuItem);

    try {
      await this.prisma.branchMenuItem.update({
        where: {
          id: branchMenuItem.id,
          organizationId: branchMenuItem.organizationId,
          branchId: branchMenuItem.branchId,
        },
        data: {
          priceOverride: data.priceOverride,
          status: data.status,
          availability: data.availability,
          updatedAt: data.updatedAt,
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  private isBranchMenuItemUniqueConstraintViolation(
    error: unknown,
  ): error is Prisma.PrismaClientKnownRequestError {
    if (
      !(error instanceof Prisma.PrismaClientKnownRequestError) ||
      error.code !== 'P2002'
    ) {
      return false;
    }

    const target = error.meta?.target;

    const normalizedTarget = (
      Array.isArray(target)
        ? target.join('_')
        : typeof target === 'string'
          ? target
          : ''
    ).toLowerCase();

    return (
      normalizedTarget.includes('branchid') &&
      normalizedTarget.includes('menuitemid')
    );
  }
}
