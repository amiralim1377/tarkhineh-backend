import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  CHARGE_TYPE,
  type ChargeType,
} from '../../../domain/types/charge-type.type.js';
import {
  FULFILLMENT_TYPE,
  type FulfillmentType,
} from '../../../domain/types/fulfillment-type.type.js';
import {
  QUOTE_PURPOSE,
  type QuotePurpose,
} from '../../../domain/types/quote-purpose.type.js';
import {
  ROUNDING_MODE,
  type RoundingMode,
} from '../../../domain/types/rounding-mode.type.js';
import {
  TAX_CALCULATION_BASIS,
  type TaxCalculationBasis,
} from '../../../domain/types/tax-calculation-basis.type.js';

export class QuoteLineInputDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440010' })
  @IsString()
  @IsNotEmpty()
  branchMenuItemId!: string;

  @ApiProperty({ example: 2, minimum: 1 })
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  quantity!: number;
}

export class ExplicitChargeInputDto {
  @ApiProperty({ example: 'DELIVERY_FEE' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ enum: Object.values(CHARGE_TYPE), example: 'DELIVERY' })
  @IsIn(Object.values(CHARGE_TYPE))
  type!: ChargeType;

  @ApiProperty({ example: 'هزینه ارسال' })
  @IsString()
  @IsNotEmpty()
  label!: string;

  @ApiProperty({ example: 35000, minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  amountInToman!: number;

  @ApiProperty({ example: false })
  @IsBoolean()
  taxable!: boolean;
}

export class TaxOverrideInputDto {
  @ApiProperty({ example: 900, minimum: 0, maximum: 10000 })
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

  @ApiProperty({ enum: Object.values(ROUNDING_MODE), example: 'HALF_UP' })
  @IsIn(Object.values(ROUNDING_MODE))
  roundingMode!: RoundingMode;
}

export class CalculatePriceQuoteDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440001' })
  @IsUUID()
  branchId!: string;

  @ApiPropertyOptional({
    enum: Object.values(QUOTE_PURPOSE),
    example: 'MANUAL_QUOTE',
  })
  @IsOptional()
  @IsIn(Object.values(QUOTE_PURPOSE))
  purpose?: QuotePurpose;

  @ApiPropertyOptional({
    enum: Object.values(FULFILLMENT_TYPE),
    example: 'DELIVERY',
  })
  @IsOptional()
  @IsIn(Object.values(FULFILLMENT_TYPE))
  fulfillmentType?: FulfillmentType;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  allowNonOrderableItems?: boolean;

  @ApiProperty({ type: [QuoteLineInputDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuoteLineInputDto)
  items!: QuoteLineInputDto[];

  @ApiPropertyOptional({ type: [ExplicitChargeInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExplicitChargeInputDto)
  explicitCharges?: ExplicitChargeInputDto[];

  @ApiPropertyOptional({ type: TaxOverrideInputDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => TaxOverrideInputDto)
  taxOverride?: TaxOverrideInputDto;
}

export class IssuePriceQuoteDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440001' })
  @IsUUID()
  branchId!: string;

  @ApiPropertyOptional({
    enum: [QUOTE_PURPOSE.ORDER_CHECKOUT, QUOTE_PURPOSE.MANUAL_QUOTE],
    example: 'ORDER_CHECKOUT',
  })
  @IsOptional()
  @IsIn([QUOTE_PURPOSE.ORDER_CHECKOUT, QUOTE_PURPOSE.MANUAL_QUOTE])
  purpose?: QuotePurpose;

  @ApiPropertyOptional({
    enum: Object.values(FULFILLMENT_TYPE),
    example: 'DELIVERY',
  })
  @IsOptional()
  @IsIn(Object.values(FULFILLMENT_TYPE))
  fulfillmentType?: FulfillmentType;

  @ApiPropertyOptional({ example: '550e8400-e29b-41d4-a716-446655440099' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  cartId?: string;

  @ApiProperty({ type: [QuoteLineInputDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuoteLineInputDto)
  items!: QuoteLineInputDto[];

  @ApiPropertyOptional({ type: [ExplicitChargeInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExplicitChargeInputDto)
  explicitCharges?: ExplicitChargeInputDto[];

  @ApiPropertyOptional({ type: TaxOverrideInputDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => TaxOverrideInputDto)
  taxOverride?: TaxOverrideInputDto;
}
