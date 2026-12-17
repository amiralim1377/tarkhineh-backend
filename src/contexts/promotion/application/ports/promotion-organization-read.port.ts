export const PROMOTION_ORGANIZATION_READ_PORT = Symbol(
  'PROMOTION_ORGANIZATION_READ_PORT',
);

export interface PromotionOrganizationSummary {
  readonly id: string;
  readonly name: string;
  readonly status: 'ACTIVE' | 'SUSPENDED';
}

export interface PromotionBranchSummary {
  readonly id: string;
  readonly organizationId: string;
  readonly status: 'ACTIVE' | 'INACTIVE';
  readonly timeZoneId: string;
}

export interface PromotionOrganizationReadPort {
  findOrganizationById(
    organizationId: string,
  ): Promise<PromotionOrganizationSummary | null>;

  findBranchById(branchId: string): Promise<PromotionBranchSummary | null>;

  findBranchesByOrganizationAndIds(
    organizationId: string,
    branchIds: readonly string[],
  ): Promise<ReadonlyMap<string, PromotionBranchSummary>>;
}
