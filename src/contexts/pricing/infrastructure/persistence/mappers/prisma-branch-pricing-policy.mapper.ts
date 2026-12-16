import {
  BranchPricingPolicy,
  type BranchChargeRuleInput,
} from '../../../domain/entities/branch-pricing-policy.entity.js';
import type { ChargeApplicability } from '../../../domain/types/charge-applicability.type.js';
import type { ChargeType } from '../../../domain/types/charge-type.type.js';
import type { PricingCurrency } from '../../../domain/types/pricing-currency.type.js';
import type { RoundingMode } from '../../../domain/types/rounding-mode.type.js';
import type { TaxCalculationBasis } from '../../../domain/types/tax-calculation-basis.type.js';

export interface PrismaBranchPricingChargeRuleRecord {
  readonly id: string;
  readonly policyId: string;
  readonly code: string;
  readonly type: ChargeType;
  readonly label: string;
  readonly amountInToman: bigint;
  readonly applicability: ChargeApplicability;
  readonly taxable: boolean;
  readonly isEnabled: boolean;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface PrismaBranchPricingPolicyRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly currency: PricingCurrency;
  readonly taxRateBps: number;
  readonly taxCalculationBasis: TaxCalculationBasis;
  readonly roundingMode: RoundingMode;
  readonly version: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly chargeRules: readonly PrismaBranchPricingChargeRuleRecord[];
}

export class PrismaBranchPricingPolicyMapper {
  static toDomain(record: PrismaBranchPricingPolicyRecord): BranchPricingPolicy {
    const chargeRules: BranchChargeRuleInput[] = record.chargeRules.map(
      (rule) => {
        const amountInToman = Number(rule.amountInToman);
        if (!Number.isSafeInteger(amountInToman) || amountInToman < 0) {
          throw new RangeError(
            `Persisted branch pricing charge rule amount exceeds safe integer range. Rule ID: ${rule.id}`,
          );
        }

        return {
          code: rule.code,
          type: rule.type,
          label: rule.label,
          amountInToman,
          applicability: rule.applicability,
          taxable: rule.taxable,
          isEnabled: rule.isEnabled,
        };
      },
    );

    return BranchPricingPolicy.reconstitute({
      id: record.id,
      organizationId: record.organizationId,
      branchId: record.branchId,
      currency: record.currency,
      taxRateBps: record.taxRateBps,
      taxCalculationBasis: record.taxCalculationBasis,
      roundingMode: record.roundingMode,
      chargeRules,
      version: record.version,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });
  }

  static toPersistence(policy: BranchPricingPolicy) {
    return {
      id: policy.id,
      organizationId: policy.organizationId,
      branchId: policy.branchId,
      currency: policy.currency,
      taxRateBps: policy.taxRate.basisPoints,
      taxCalculationBasis: policy.taxCalculationBasis,
      roundingMode: policy.roundingMode,
      version: policy.version,
      createdAt: policy.createdAt,
      updatedAt: policy.updatedAt,
    };
  }
}
