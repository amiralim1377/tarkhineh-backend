export const ORDER_ORGANIZATION_BRANCH_PORT = Symbol(
  'ORDER_ORGANIZATION_BRANCH_PORT',
);

export interface OrderOrganizationSummary {
  readonly id: string;
  readonly status: string;
}

export interface OrderBranchSummary {
  readonly id: string;
  readonly organizationId: string;
  readonly status: string;
}

export interface OrderOrganizationBranchPort {
  findOrganizationById(
    organizationId: string,
  ): Promise<OrderOrganizationSummary | null>;

  findBranchById(branchId: string): Promise<OrderBranchSummary | null>;
}
