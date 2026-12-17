import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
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
  FULFILLMENT_TYPE,
  type FulfillmentType,
} from '../../../domain/types/fulfillment-type.type.js';
import {
  QUOTE_PURPOSE,
  type QuotePurpose,
} from '../../../domain/types/quote-purpose.type.js';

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

export class CalculatePriceQuoteDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440001' })
  @IsUUID()
  branchId!: string;

  @ApiPropertyOptional({
    enum: [QUOTE_PURPOSE.CART_PREVIEW, QUOTE_PURPOSE.MANUAL_QUOTE],
    example: 'MANUAL_QUOTE',
  })
  @IsOptional()
  @IsIn([QUOTE_PURPOSE.CART_PREVIEW, QUOTE_PURPOSE.MANUAL_QUOTE])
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

  @ApiPropertyOptional({
    type: [String],
    example: ['SUMMER20'],
    description: 'Optional coupon codes to evaluate during preview.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  couponCodes?: string[];

  @ApiProperty({ type: [QuoteLineInputDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuoteLineInputDto)
  items!: QuoteLineInputDto[];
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

  @ApiPropertyOptional({
    type: [String],
    example: ['SUMMER20'],
    description: 'Optional coupon codes to validate and apply on the quote.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  couponCodes?: string[];

  @ApiProperty({ type: [QuoteLineInputDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuoteLineInputDto)
  items!: QuoteLineInputDto[];
}
