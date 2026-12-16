export interface GetBranchPricingPolicyQueryInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly branchId: string;
}

export class GetBranchPricingPolicyQuery {
  constructor(readonly input: GetBranchPricingPolicyQueryInput) {}
}
