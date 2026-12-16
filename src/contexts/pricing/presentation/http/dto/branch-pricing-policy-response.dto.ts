import { ApiProperty } from '@nestjs/swagger';
import type {
  BranchChargeRuleReadModel,
  BranchPricingPolicyReadModel,
} from '../../../application/read-models/branch-pricing-policy.read-model.js';
import type { ChargeApplicability } from '../../../domain/types/charge-applicability.type.js';
import type { ChargeType } from '../../../domain/types/charge-type.type.js';
import type { PricingCurrency } from '../../../domain/types/pricing-currency.type.js';
import type { RoundingMode } from '../../../domain/types/rounding-mode.type.js';
import type { TaxCalculationBasis } from '../../../domain/types/tax-calculation-basis.type.js';

export class BranchChargeRuleResponseDto {
  @ApiProperty()
  readonly code: string;

  @ApiProperty()
  readonly type: ChargeType;

  @ApiProperty()
  readonly label: string;

  @ApiProperty()
  readonly amountInToman: number;

  @ApiProperty()
  readonly applicability: ChargeApplicability;

  @ApiProperty()
  readonly taxable: boolean;

  @ApiProperty()
  readonly isEnabled: boolean;

  constructor(model: BranchChargeRuleReadModel) {
    this.code = model.code;
    this.type = model.type;
    this.label = model.label;
    this.amountInToman = model.amountInToman;
    this.applicability = model.applicability;
    this.taxable = model.taxable;
    this.isEnabled = model.isEnabled;
  }

  static from(model: BranchChargeRuleReadModel): BranchChargeRuleResponseDto {
    return new BranchChargeRuleResponseDto(model);
  }
}

export class BranchPricingPolicyResponseDto {
  @ApiProperty({ nullable: true })
  readonly id: string | null;

  @ApiProperty()
  readonly organizationId: string;

  @ApiProperty()
  readonly branchId: string;

  @ApiProperty()
  readonly isConfigured: boolean;

  @ApiProperty()
  readonly currency: PricingCurrency;

  @ApiProperty()
  readonly taxRateBps: number;

  @ApiProperty()
  readonly taxCalculationBasis: TaxCalculationBasis;

  @ApiProperty()
  readonly roundingMode: RoundingMode;

  @ApiProperty({ type: [BranchChargeRuleResponseDto] })
  readonly chargeRules: BranchChargeRuleResponseDto[];

  @ApiProperty()
  readonly version: number;

  @ApiProperty({ nullable: true })
  readonly createdAt: Date | null;

  @ApiProperty({ nullable: true })
  readonly updatedAt: Date | null;

  constructor(model: BranchPricingPolicyReadModel) {
    this.id = model.id;
    this.organizationId = model.organizationId;
    this.branchId = model.branchId;
    this.isConfigured = model.isConfigured;
    this.currency = model.currency;
    this.taxRateBps = model.taxRateBps;
    this.taxCalculationBasis = model.taxCalculationBasis;
    this.roundingMode = model.roundingMode;
    this.chargeRules = model.chargeRules.map((rule) =>
      BranchChargeRuleResponseDto.from(rule),
    );
    this.version = model.version;
    this.createdAt = model.createdAt;
    this.updatedAt = model.updatedAt;
  }

  static from(
    model: BranchPricingPolicyReadModel,
  ): BranchPricingPolicyResponseDto {
    return new BranchPricingPolicyResponseDto(model);
  }
}
