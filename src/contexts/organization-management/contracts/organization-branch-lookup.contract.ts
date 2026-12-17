import type {
  BranchStatus,
  OrganizationStatus,
} from './lifecycle-status.contract.js';

export const ORGANIZATION_BRANCH_LOOKUP = Symbol(
  'ORGANIZATION_BRANCH_LOOKUP',
);

export interface OrganizationBranchLookupOrganization {
  readonly id: string;
  readonly name: string;
  readonly status: OrganizationStatus;
}

export interface OrganizationBranchLookupBranch {
  readonly id: string;
  readonly organizationId: string;
  readonly status: BranchStatus;
  readonly timeZoneId: string;
}

export interface OrganizationBranchLookup {
  findOrganizationById(
    organizationId: string,
  ): Promise<OrganizationBranchLookupOrganization | null>;

  findBranchById(
    branchId: string,
  ): Promise<OrganizationBranchLookupBranch | null>;

  findBranchesByOrganizationAndIds(
    organizationId: string,
    branchIds: readonly string[],
  ): Promise<readonly OrganizationBranchLookupBranch[]>;
}
