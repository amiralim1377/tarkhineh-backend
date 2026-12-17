import { Inject, Injectable } from '@nestjs/common';
import {
  ORGANIZATION_BRANCH_LOOKUP,
  type OrganizationBranchLookup,
} from '../../../organization-management/contracts/organization-branch-lookup.contract.js';
import type {
  PromotionBranchSummary,
  PromotionOrganizationReadPort,
  PromotionOrganizationSummary,
} from '../../application/ports/promotion-organization-read.port.js';

@Injectable()
export class OrganizationContextPromotionReadAdapter
  implements PromotionOrganizationReadPort
{
  constructor(
    @Inject(ORGANIZATION_BRANCH_LOOKUP)
    private readonly lookup: OrganizationBranchLookup,
  ) {}

  async findOrganizationById(
    organizationId: string,
  ): Promise<PromotionOrganizationSummary | null> {
    return this.lookup.findOrganizationById(organizationId);
  }

  async findBranchById(
    branchId: string,
  ): Promise<PromotionBranchSummary | null> {
    return this.lookup.findBranchById(branchId);
  }

  async findBranchesByOrganizationAndIds(
    organizationId: string,
    branchIds: readonly string[],
  ): Promise<ReadonlyMap<string, PromotionBranchSummary>> {
    const branches = await this.lookup.findBranchesByOrganizationAndIds(
      organizationId,
      branchIds,
    );
    return new Map(branches.map((branch) => [branch.id, branch]));
  }
}
