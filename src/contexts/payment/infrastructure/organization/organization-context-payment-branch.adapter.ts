import { Inject, Injectable } from '@nestjs/common';

import {
  ORGANIZATION_BRANCH_LOOKUP,
  type OrganizationBranchLookup,
} from '../../../organization-management/contracts/organization-branch-lookup.contract.js';
import type { PaymentOrganizationBranchPort } from '../../application/ports/payment-supporting.ports.js';

@Injectable()
export class OrganizationContextPaymentBranchAdapter
  implements PaymentOrganizationBranchPort
{
  constructor(
    @Inject(ORGANIZATION_BRANCH_LOOKUP)
    private readonly lookup: OrganizationBranchLookup,
  ) {}

  async findOrganizationById(organizationId: string) {
    const org = await this.lookup.findOrganizationById(organizationId);
    return org ? { id: org.id, status: org.status } : null;
  }

  async findBranchById(branchId: string) {
    const branch = await this.lookup.findBranchById(branchId);
    return branch
      ? {
          id: branch.id,
          organizationId: branch.organizationId,
          status: branch.status,
        }
      : null;
  }

  async findBranchesByOrganizationAndIds(
    organizationId: string,
    branchIds: readonly string[],
  ) {
    const branches = await this.lookup.findBranchesByOrganizationAndIds(
      organizationId,
      branchIds,
    );
    return branches.map((b) => ({
      id: b.id,
      organizationId: b.organizationId,
    }));
  }
}
