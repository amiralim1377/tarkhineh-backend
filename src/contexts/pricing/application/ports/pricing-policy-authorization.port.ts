export const PRICING_POLICY_AUTHORIZATION_PORT = Symbol(
  'PRICING_POLICY_AUTHORIZATION_PORT',
);

export interface PricingPolicyAuthorizationInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly branchId: string;
}

export interface PricingPolicyAuthorizationPort {
  canReadBranchPricingPolicy(
    input: PricingPolicyAuthorizationInput,
  ): Promise<boolean>;

  canManageBranchPricingPolicy(
    input: PricingPolicyAuthorizationInput,
  ): Promise<boolean>;
}
