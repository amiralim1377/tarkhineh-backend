import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import type {
  OrganizationBranchLookup,
  OrganizationBranchLookupBranch,
  OrganizationBranchLookupOrganization,
} from '../../contracts/organization-branch-lookup.contract.js';

type LookupPrismaClient = Pick<
  Prisma.TransactionClient,
  'organization' | 'branch'
>;

@Injectable()
export class PrismaOrganizationBranchLookupRepository
  implements OrganizationBranchLookup
{
  constructor(
    @Inject(PrismaService)
    private readonly prisma: LookupPrismaClient,
  ) {}

  async findOrganizationById(
    organizationId: string,
  ): Promise<OrganizationBranchLookupOrganization | null> {
    const normalizedId = organizationId.trim();
    if (!normalizedId) {
      return null;
    }

    try {
      const record = await this.prisma.organization.findUnique({
        where: { id: normalizedId },
        select: {
          id: true,
          name: true,
          status: true,
        },
      });
      return record;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findBranchById(
    branchId: string,
  ): Promise<OrganizationBranchLookupBranch | null> {
    const normalizedId = branchId.trim();
    if (!normalizedId) {
      return null;
    }

    try {
      const record = await this.prisma.branch.findUnique({
        where: { id: normalizedId },
        select: {
          id: true,
          organizationId: true,
          status: true,
          timeZoneId: true,
        },
      });
      return record;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findBranchesByOrganizationAndIds(
    organizationId: string,
    branchIds: readonly string[],
  ): Promise<readonly OrganizationBranchLookupBranch[]> {
    const normalizedOrgId = organizationId.trim();
    const normalizedIds = [
      ...new Set(branchIds.map((id) => id.trim()).filter(Boolean)),
    ];

    if (!normalizedOrgId || normalizedIds.length === 0) {
      return [];
    }

    try {
      return await this.prisma.branch.findMany({
        where: {
          organizationId: normalizedOrgId,
          id: { in: normalizedIds },
        },
        select: {
          id: true,
          organizationId: true,
          status: true,
          timeZoneId: true,
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }
}
