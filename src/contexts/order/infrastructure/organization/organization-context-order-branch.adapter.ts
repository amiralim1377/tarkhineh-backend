import { Inject, Injectable } from '@nestjs/common';

import {
  ORGANIZATION_BRANCH_LOOKUP,
  type OrganizationBranchLookup,
} from '../../../organization-management/contracts/organization-branch-lookup.contract.js';
import type {
  OrderBranchSummary,
  OrderOrganizationBranchPort,
  OrderOrganizationSummary,
} from '../../application/ports/order-organization-branch.port.js';

@Injectable()
export class OrganizationContextOrderBranchAdapter
  implements OrderOrganizationBranchPort
{
  constructor(
    @Inject(ORGANIZATION_BRANCH_LOOKUP)
    private readonly orgBranchLookup: OrganizationBranchLookup,
  ) {}

  async findOrganizationById(
    organizationId: string,
  ): Promise<OrderOrganizationSummary | null> {
    const org = await this.orgBranchLookup.findOrganizationById(organizationId);
    if (!org) {
      return null;
    }

    return {
      id: org.id,
      status: org.status,
    };
  }

  async findBranchById(branchId: string): Promise<OrderBranchSummary | null> {
    const branch = await this.orgBranchLookup.findBranchById(branchId);
    if (!branch) {
      return null;
    }

    return {
      id: branch.id,
      organizationId: branch.organizationId,
      status: branch.status,
    };
  }
}
