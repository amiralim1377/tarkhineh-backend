import type { Prisma } from '../../../../../generated/prisma/client.js';
import { Branch } from '../../../domain/entities/branch.js';

export const branchPersistenceSelect = {
  id: true,
  organizationId: true,
  nameFa: true,
  nameEn: true,
  slug: true,
  status: true,
  phoneNumber: true,
  addressFa: true,
  addressEn: true,
  cityFa: true,
  cityEn: true,
  postalCode: true,
  countryCode: true,
  latitude: true,
  longitude: true,
  timeZoneId: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.BranchSelect;

export type BranchPersistenceRecord = Prisma.BranchGetPayload<{
  select: typeof branchPersistenceSelect;
}>;

export class BranchPersistenceMapper {
  static toDomain(record: BranchPersistenceRecord): Branch {
    return Branch.reconstitute({
      id: record.id,
      organizationId: record.organizationId,
      nameFa: record.nameFa,
      nameEn: record.nameEn,
      slug: record.slug,
      status: record.status,
      phoneNumber: record.phoneNumber,
      addressFa: record.addressFa,
      addressEn: record.addressEn,
      cityFa: record.cityFa,
      cityEn: record.cityEn,
      postalCode: record.postalCode,
      countryCode: record.countryCode,
      latitude: record.latitude,
      longitude: record.longitude,
      timeZoneId: record.timeZoneId,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });
  }

  static toCreateInput(branch: Branch): Prisma.BranchUncheckedCreateInput {
    return {
      id: branch.id,
      organizationId: branch.organizationId,
      nameFa: branch.nameFa,
      nameEn: branch.nameEn,
      slug: branch.slug,
      status: branch.status,
      phoneNumber: branch.phoneNumber,
      addressFa: branch.addressFa,
      addressEn: branch.addressEn,
      cityFa: branch.cityFa,
      cityEn: branch.cityEn,
      postalCode: branch.postalCode,
      countryCode: branch.countryCode,
      latitude: branch.latitude,
      longitude: branch.longitude,
      timeZoneId: branch.timeZoneId,
      createdAt: branch.createdAt,
      updatedAt: branch.updatedAt,
    };
  }

  static toUpdateInput(branch: Branch): Prisma.BranchUncheckedUpdateInput {
    return {
      nameFa: branch.nameFa,
      nameEn: branch.nameEn,
      status: branch.status,
      phoneNumber: branch.phoneNumber,
      addressFa: branch.addressFa,
      addressEn: branch.addressEn,
      cityFa: branch.cityFa,
      cityEn: branch.cityEn,
      postalCode: branch.postalCode,
      countryCode: branch.countryCode,
      latitude: branch.latitude,
      longitude: branch.longitude,
      timeZoneId: branch.timeZoneId,
      updatedAt: branch.updatedAt,
    };
  }
}
