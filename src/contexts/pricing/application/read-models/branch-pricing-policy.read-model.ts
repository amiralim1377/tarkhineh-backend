import type { ChargeApplicability } from '../../domain/types/charge-applicability.type.js';
import type { ChargeType } from '../../domain/types/charge-type.type.js';
import type { PricingCurrency } from '../../domain/types/pricing-currency.type.js';
import type { RoundingMode } from '../../domain/types/rounding-mode.type.js';
import type { TaxCalculationBasis } from '../../domain/types/tax-calculation-basis.type.js';

export interface BranchChargeRuleReadModel {
  readonly code: string;
  readonly type: ChargeType;
  readonly label: string;
  readonly amountInToman: number;
  readonly applicability: ChargeApplicability;
  readonly taxable: boolean;
  readonly isEnabled: boolean;
}

export interface BranchPricingPolicyReadModel {
  readonly id: string | null;
  readonly organizationId: string;
  readonly branchId: string;
  readonly isConfigured: boolean;
  readonly currency: PricingCurrency;
  readonly taxRateBps: number;
  readonly taxCalculationBasis: TaxCalculationBasis;
  readonly roundingMode: RoundingMode;
  readonly chargeRules: readonly BranchChargeRuleReadModel[];
  readonly version: number;
  readonly createdAt: Date | null;
  readonly updatedAt: Date | null;
}
