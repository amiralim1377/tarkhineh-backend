import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { OrganizationSlugAlreadyExistsError } from '../../application/errors/organization-slug-already-exists.error.js';
import type { OrganizationRepository } from '../../application/ports/organization.repository.js';
import { Organization } from '../../domain/entities/organization.js';
import { isPrismaUniqueConstraintForFields } from './prisma-unique-constraint.util.js';

type OrganizationPrismaClient = Pick<Prisma.TransactionClient, 'organization'>;

const organizationSelect = {
  id: true,
  name: true,
  slug: true,
  ownerUserId: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.OrganizationSelect;

@Injectable()
export class PrismaOrganizationRepository implements OrganizationRepository {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: OrganizationPrismaClient,
  ) {}

  async existsBySlug(slug: string): Promise<boolean> {
    try {
      const organization = await this.prisma.organization.findUnique({
        where: {
          slug,
        },
        select: {
          id: true,
        },
      });

      return organization !== null;
    } catch (error: unknown) {
      throw normalizePrismaError(error);
    }
  }

  async save(organization: Organization): Promise<void> {
    try {
      await this.prisma.organization.create({
        data: {
          id: organization.id,
          name: organization.name,
          slug: organization.slug,
          ownerUserId: organization.ownerUserId,
          status: organization.status,
          createdAt: organization.createdAt,
          updatedAt: organization.updatedAt,
        },
      });
    } catch (error: unknown) {
      if (this.isOrganizationSlugUniqueConstraintError(error)) {
        throw new OrganizationSlugAlreadyExistsError(organization.slug);
      }

      throw normalizePrismaError(error);
    }
  }

  async findById(organizationId: string): Promise<Organization | null> {
    const persistedOrganization = await this.prisma.organization
      .findUnique({
        where: {
          id: organizationId,
        },
        select: organizationSelect,
      })
      .catch((error: unknown) => {
        throw normalizePrismaError(error);
      });

    if (persistedOrganization === null) {
      return null;
    }

    return Organization.reconstitute(persistedOrganization);
  }

  async update(organization: Organization): Promise<void> {
    try {
      await this.prisma.organization.update({
        where: {
          id: organization.id,
        },
        data: {
          name: organization.name,
          ownerUserId: organization.ownerUserId,
          status: organization.status,
          updatedAt: organization.updatedAt,
        },
      });
    } catch (error: unknown) {
      throw normalizePrismaError(error);
    }
  }

  private isOrganizationSlugUniqueConstraintError(error: unknown): boolean {
    return isPrismaUniqueConstraintForFields(error, ['slug']);
  }
}
