import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  CHARGE_APPLICABILITY,
  type ChargeApplicability,
} from '../../../domain/types/charge-applicability.type.js';
import {
  CHARGE_TYPE,
  type ChargeType,
} from '../../../domain/types/charge-type.type.js';
import {
  ROUNDING_MODE,
  type RoundingMode,
} from '../../../domain/types/rounding-mode.type.js';
import {
  TAX_CALCULATION_BASIS,
  type TaxCalculationBasis,
} from '../../../domain/types/tax-calculation-basis.type.js';

export class BranchChargeRuleDto {
  @ApiProperty({ example: 'PACKAGING_FEE' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ enum: Object.values(CHARGE_TYPE), example: 'PACKAGING' })
  @IsIn(Object.values(CHARGE_TYPE))
  type!: ChargeType;

  @ApiProperty({ example: 'هزینه بسته‌بندی' })
  @IsString()
  @IsNotEmpty()
  label!: string;

  @ApiProperty({ example: 15000, minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  amountInToman!: number;

  @ApiProperty({
    enum: Object.values(CHARGE_APPLICABILITY),
    example: 'ALWAYS',
  })
  @IsIn(Object.values(CHARGE_APPLICABILITY))
  applicability!: ChargeApplicability;

  @ApiProperty({ example: false })
  @IsBoolean()
  taxable!: boolean;

  @ApiProperty({ example: true })
  @IsBoolean()
  isEnabled!: boolean;
}

export class UpsertBranchPricingPolicyDto {
  @ApiProperty({
    description: 'Tax rate in basis points (e.g., 900 = 9%, 0 = no tax).',
    example: 900,
    minimum: 0,
    maximum: 10000,
  })
  @IsInt()
  @Min(0)
  @Max(10000)
  taxRateBps!: number;

  @ApiProperty({
    enum: Object.values(TAX_CALCULATION_BASIS),
    example: 'ITEMS_SUBTOTAL',
  })
  @IsIn(Object.values(TAX_CALCULATION_BASIS))
  taxCalculationBasis!: TaxCalculationBasis;

  @ApiProperty({
    enum: Object.values(ROUNDING_MODE),
    example: 'HALF_UP',
  })
  @IsIn(Object.values(ROUNDING_MODE))
  roundingMode!: RoundingMode;

  @ApiProperty({ type: [BranchChargeRuleDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BranchChargeRuleDto)
  chargeRules!: BranchChargeRuleDto[];
}
