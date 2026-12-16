import type { BranchChargeRuleInput } from '../../../domain/entities/branch-pricing-policy.entity.js';
import type { RoundingMode } from '../../../domain/types/rounding-mode.type.js';
import type { TaxCalculationBasis } from '../../../domain/types/tax-calculation-basis.type.js';

export interface UpsertBranchPricingPolicyCommandInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly taxRateBps: number;
  readonly taxCalculationBasis: TaxCalculationBasis;
  readonly roundingMode: RoundingMode;
  readonly chargeRules: readonly BranchChargeRuleInput[];
}

export class UpsertBranchPricingPolicyCommand {
  constructor(readonly input: UpsertBranchPricingPolicyCommandInput) {}
}
