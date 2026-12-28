import type { Prisma } from '../../../../../generated/prisma/client.js';
import { Organization } from '../../../domain/entities/organization.js';

export const organizationPersistenceSelect = {
  id: true,
  name: true,
  slug: true,
  ownerUserId: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.OrganizationSelect;

export type OrganizationPersistenceRecord = Prisma.OrganizationGetPayload<{
  select: typeof organizationPersistenceSelect;
}>;

export class OrganizationPersistenceMapper {
  static toDomain(record: OrganizationPersistenceRecord): Organization {
    return Organization.reconstitute({
      id: record.id,
      name: record.name,
      slug: record.slug,
      ownerUserId: record.ownerUserId,
      status: record.status,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });
  }

  static toCreateInput(
    organization: Organization,
  ): Prisma.OrganizationUncheckedCreateInput {
    return {
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
      ownerUserId: organization.ownerUserId,
      status: organization.status,
      createdAt: organization.createdAt,
      updatedAt: organization.updatedAt,
    };
  }

  static toUpdateInput(
    organization: Organization,
  ): Prisma.OrganizationUncheckedUpdateInput {
    return {
      name: organization.name,
      ownerUserId: organization.ownerUserId,
      status: organization.status,
      updatedAt: organization.updatedAt,
    };
  }
}
