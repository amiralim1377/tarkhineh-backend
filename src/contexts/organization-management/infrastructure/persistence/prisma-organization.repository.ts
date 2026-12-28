import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { OrganizationSlugAlreadyExistsError } from '../../application/errors/organization-slug-already-exists.error.js';
import { Organization } from '../../domain/entities/organization.js';
import {
  OrganizationPersistenceMapper,
  organizationPersistenceSelect,
} from './mappers/organization.persistence-mapper.js';
import { isPrismaUniqueConstraintForFields } from './prisma-unique-constraint.util.js';
import { OrganizationRepository } from '../../application/ports/organization-repository.port.js';

type OrganizationPrismaClient = Pick<Prisma.TransactionClient, 'organization'>;

@Injectable()
export class PrismaOrganizationRepository implements OrganizationRepository {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: OrganizationPrismaClient,
  ) {}

  async existsBySlug(slug: string): Promise<boolean> {
    try {
      const organization = await this.prisma.organization.findUnique({
        where: { slug },
        select: { id: true },
      });

      return organization !== null;
    } catch (error: unknown) {
      throw normalizePrismaError(error);
    }
  }

  async save(organization: Organization): Promise<void> {
    try {
      await this.prisma.organization.create({
        data: OrganizationPersistenceMapper.toCreateInput(organization),
      });
    } catch (error: unknown) {
      if (isPrismaUniqueConstraintForFields(error, ['slug'])) {
        throw new OrganizationSlugAlreadyExistsError(organization.slug);
      }

      throw normalizePrismaError(error);
    }
  }

  async findById(organizationId: string): Promise<Organization | null> {
    const record = await this.prisma.organization
      .findUnique({
        where: { id: organizationId },
        select: organizationPersistenceSelect,
      })
      .catch((error: unknown) => {
        throw normalizePrismaError(error);
      });

    return record === null
      ? null
      : OrganizationPersistenceMapper.toDomain(record);
  }

  async update(organization: Organization): Promise<void> {
    try {
      await this.prisma.organization.update({
        where: {
          id: organization.id,
        },
        data: OrganizationPersistenceMapper.toUpdateInput(organization),
      });
    } catch (error: unknown) {
      throw normalizePrismaError(error);
    }
  }
}
