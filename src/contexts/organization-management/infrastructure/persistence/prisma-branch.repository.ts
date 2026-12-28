import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { BranchSlugAlreadyExistsError } from '../../application/errors/branch-slug-already-exists.error.js';
import type { BranchRepository } from '../../application/ports/branch-repository.port.js';
import type { Branch } from '../../domain/entities/branch.js';
import {
  BranchPersistenceMapper,
  branchPersistenceSelect,
} from './mappers/branch.persistence-mapper.js';
import { isPrismaUniqueConstraintForFields } from './prisma-unique-constraint.util.js';

type BranchPrismaClient = Pick<Prisma.TransactionClient, 'branch'>;

@Injectable()
export class PrismaBranchRepository implements BranchRepository {
  constructor(private readonly prisma: PrismaService) {}

  async existsBySlug(organizationId: string, slug: string): Promise<boolean> {
    try {
      const branch = await this.prisma.branch.findUnique({
        where: {
          organizationId_slug: {
            organizationId,
            slug,
          },
        },
        select: {
          id: true,
        },
      });

      return branch !== null;
    } catch (error: unknown) {
      throw normalizePrismaError(error);
    }
  }

  async save(branch: Branch): Promise<void> {
    try {
      await this.prisma.branch.create({
        data: BranchPersistenceMapper.toCreateInput(branch),
      });
    } catch (error: unknown) {
      if (
        isPrismaUniqueConstraintForFields(error, ['organizationId', 'slug'])
      ) {
        throw new BranchSlugAlreadyExistsError(
          branch.organizationId,
          branch.slug,
        );
      }

      throw normalizePrismaError(error);
    }
  }

  async findById(
    organizationId: string,
    branchId: string,
  ): Promise<Branch | null> {
    const record = await this.prisma.branch
      .findUnique({
        where: {
          id: branchId,
          organizationId,
        },
        select: branchPersistenceSelect,
      })
      .catch((error: unknown) => {
        throw normalizePrismaError(error);
      });

    return record === null ? null : BranchPersistenceMapper.toDomain(record);
  }

  async update(branch: Branch): Promise<void> {
    try {
      await this.prisma.branch.update({
        where: {
          id: branch.id,
          organizationId: branch.organizationId,
        },
        data: BranchPersistenceMapper.toUpdateInput(branch),
      });
    } catch (error: unknown) {
      throw normalizePrismaError(error);
    }
  }
}
