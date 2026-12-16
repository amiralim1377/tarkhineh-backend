import type { BranchPricingPolicy } from '../../domain/entities/branch-pricing-policy.entity.js';

export const BRANCH_PRICING_POLICY_REPOSITORY_PORT = Symbol(
  'BRANCH_PRICING_POLICY_REPOSITORY_PORT',
);

export interface BranchPricingPolicyRepository {
  findByBranchId(branchId: string): Promise<BranchPricingPolicy | null>;

  findByOrganizationAndBranchId(
    organizationId: string,
    branchId: string,
  ): Promise<BranchPricingPolicy | null>;

  save(policy: BranchPricingPolicy): Promise<void>;

  update(policy: BranchPricingPolicy): Promise<void>;
}
