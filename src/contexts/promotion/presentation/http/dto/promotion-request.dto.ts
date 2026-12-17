import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsISO8601,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { OffsetPaginationQueryDto } from '../../../../../shared/presentation/http/dto/offset-pagination-query.dto.js';
import {
  PROMOTION_ACTIVATION_MODE,
  type PromotionActivationMode,
} from '../../../domain/types/activation-mode.type.js';
import {
  DISCOUNT_EFFECT_TYPE,
  type DiscountEffectType,
} from '../../../domain/types/discount-effect-type.type.js';
import {
  DISCOUNT_TARGET_REFERENCE_TYPE,
  type DiscountTargetReferenceType,
} from '../../../domain/types/discount-target-reference-type.type.js';
import {
  DISCOUNT_TARGET_TYPE,
  type DiscountTargetType,
} from '../../../domain/types/discount-target-type.type.js';
import {
  EXECUTION_SCOPE_TYPE,
  type ExecutionScopeType,
} from '../../../domain/types/execution-scope-type.type.js';
import {
  FIXED_DISCOUNT_APPLICATION_BASIS,
  type FixedDiscountApplicationBasis,
} from '../../../domain/types/fixed-discount-application-basis.type.js';
import {
  PROMOTION_FULFILLMENT_TYPE,
  type PromotionFulfillmentType,
} from '../../../domain/types/fulfillment-channel.type.js';
import {
  PROMOTION_OWNER_TYPE,
  type PromotionOwnerType,
} from '../../../domain/types/owner-type.type.js';
import {
  PROMOTION_STATUS,
  type PromotionStatus,
} from '../../../domain/types/promotion-status.type.js';
import {
  STACKING_MODE,
  type StackingMode,
} from '../../../domain/types/stacking-mode.type.js';

const CONCRETE_FULFILLMENT_CHANNELS = [
  PROMOTION_FULFILLMENT_TYPE.DELIVERY,
  PROMOTION_FULFILLMENT_TYPE.PICKUP,
  PROMOTION_FULFILLMENT_TYPE.DINE_IN,
] as const;

export class PromotionTargetReferenceDto {
  @ApiProperty({ enum: Object.values(DISCOUNT_TARGET_REFERENCE_TYPE) })
  @IsIn(Object.values(DISCOUNT_TARGET_REFERENCE_TYPE))
  referenceType!: DiscountTargetReferenceType;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  referenceId!: string;
}

export class CreateOrganizationPromotionDto {
  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  campaignId?: string | null;

  @ApiProperty({ maxLength: 150, example: '20% Off All Pizzas' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string;

  @ApiPropertyOptional({ maxLength: 1000, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(1000)
  description?: string | null;

  @ApiProperty({ enum: Object.values(EXECUTION_SCOPE_TYPE) })
  @IsIn(Object.values(EXECUTION_SCOPE_TYPE))
  scopeType!: ExecutionScopeType;

  @ApiPropertyOptional({ type: [String], format: 'uuid' })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  selectedBranchIds?: string[];

  @ApiProperty({ example: '2026-07-01T00:00:00.000Z' })
  @IsISO8601()
  startsAt!: string;

  @ApiProperty({ example: '2026-08-01T00:00:00.000Z' })
  @IsISO8601()
  endsAt!: string;

  @ApiPropertyOptional({ enum: ['DRAFT', 'ENABLED'], default: 'DRAFT' })
  @IsOptional()
  @IsIn(['DRAFT', 'ENABLED'])
  status?: 'DRAFT' | 'ENABLED';

  @ApiProperty({ enum: Object.values(PROMOTION_ACTIVATION_MODE) })
  @IsIn(Object.values(PROMOTION_ACTIVATION_MODE))
  activationMode!: PromotionActivationMode;

  @ApiProperty({ enum: Object.values(DISCOUNT_TARGET_TYPE) })
  @IsIn(Object.values(DISCOUNT_TARGET_TYPE))
  targetType!: DiscountTargetType;

  @ApiPropertyOptional({ type: [PromotionTargetReferenceDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PromotionTargetReferenceDto)
  targetReferences?: PromotionTargetReferenceDto[];

  @ApiProperty({ enum: Object.values(DISCOUNT_EFFECT_TYPE) })
  @IsIn(Object.values(DISCOUNT_EFFECT_TYPE))
  effectType!: DiscountEffectType;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 10000,
    nullable: true,
    description: 'Percentage in basis points (1000 = 10%, 10000 = 100%).',
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(10_000)
  percentageBps?: number | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  fixedAmountInToman?: number | null;

  @ApiPropertyOptional({
    enum: Object.values(FIXED_DISCOUNT_APPLICATION_BASIS),
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsIn(Object.values(FIXED_DISCOUNT_APPLICATION_BASIS))
  applicationBasis?: FixedDiscountApplicationBasis | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  maxDiscountAmountInToman?: number | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  minOrderSubtotalInToman?: number | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  minEligibleQuantity?: number | null;

  @ApiPropertyOptional({
    type: [String],
    enum: CONCRETE_FULFILLMENT_CHANNELS,
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsArray()
  @IsIn(CONCRETE_FULFILLMENT_CHANNELS, { each: true })
  allowedFulfillmentTypes?: PromotionFulfillmentType[] | null;

  @ApiPropertyOptional({ minimum: 0, maximum: 100000, default: 100 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  priority?: number;

  @ApiProperty({ enum: Object.values(STACKING_MODE) })
  @IsIn(Object.values(STACKING_MODE))
  stackingMode!: StackingMode;

  @ApiPropertyOptional({ maxLength: 64, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  exclusivityGroup?: string | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  maxTotalApplications?: number | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  maxApplicationsPerCustomer?: number | null;
}

export class CreateBranchPromotionDto {
  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  campaignId?: string | null;

  @ApiProperty({ maxLength: 150, example: 'Weekend Branch Special' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string;

  @ApiPropertyOptional({ maxLength: 1000, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(1000)
  description?: string | null;

  @ApiProperty({ example: '2026-07-01T00:00:00.000Z' })
  @IsISO8601()
  startsAt!: string;

  @ApiProperty({ example: '2026-08-01T00:00:00.000Z' })
  @IsISO8601()
  endsAt!: string;

  @ApiPropertyOptional({ enum: ['DRAFT', 'ENABLED'], default: 'DRAFT' })
  @IsOptional()
  @IsIn(['DRAFT', 'ENABLED'])
  status?: 'DRAFT' | 'ENABLED';

  @ApiProperty({ enum: Object.values(PROMOTION_ACTIVATION_MODE) })
  @IsIn(Object.values(PROMOTION_ACTIVATION_MODE))
  activationMode!: PromotionActivationMode;

  @ApiProperty({ enum: Object.values(DISCOUNT_TARGET_TYPE) })
  @IsIn(Object.values(DISCOUNT_TARGET_TYPE))
  targetType!: DiscountTargetType;

  @ApiPropertyOptional({ type: [PromotionTargetReferenceDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PromotionTargetReferenceDto)
  targetReferences?: PromotionTargetReferenceDto[];

  @ApiProperty({ enum: Object.values(DISCOUNT_EFFECT_TYPE) })
  @IsIn(Object.values(DISCOUNT_EFFECT_TYPE))
  effectType!: DiscountEffectType;

  @ApiPropertyOptional({ minimum: 1, maximum: 10000, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(10_000)
  percentageBps?: number | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  fixedAmountInToman?: number | null;

  @ApiPropertyOptional({
    enum: Object.values(FIXED_DISCOUNT_APPLICATION_BASIS),
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsIn(Object.values(FIXED_DISCOUNT_APPLICATION_BASIS))
  applicationBasis?: FixedDiscountApplicationBasis | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  maxDiscountAmountInToman?: number | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  minOrderSubtotalInToman?: number | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  minEligibleQuantity?: number | null;

  @ApiPropertyOptional({
    type: [String],
    enum: CONCRETE_FULFILLMENT_CHANNELS,
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsArray()
  @IsIn(CONCRETE_FULFILLMENT_CHANNELS, { each: true })
  allowedFulfillmentTypes?: PromotionFulfillmentType[] | null;

  @ApiPropertyOptional({ minimum: 0, maximum: 100000, default: 100 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  priority?: number;

  @ApiProperty({ enum: Object.values(STACKING_MODE) })
  @IsIn(Object.values(STACKING_MODE))
  stackingMode!: StackingMode;

  @ApiPropertyOptional({ maxLength: 64, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  exclusivityGroup?: string | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  maxTotalApplications?: number | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  maxApplicationsPerCustomer?: number | null;
}

export class UpdatePromotionDto {
  @ApiPropertyOptional({ maxLength: 150 })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name?: string;

  @ApiPropertyOptional({ maxLength: 1000, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(1000)
  description?: string | null;

  @ApiPropertyOptional({ enum: Object.values(EXECUTION_SCOPE_TYPE) })
  @IsOptional()
  @IsIn(Object.values(EXECUTION_SCOPE_TYPE))
  scopeType?: ExecutionScopeType;

  @ApiPropertyOptional({ type: [String], format: 'uuid' })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  selectedBranchIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  startsAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  endsAt?: string;

  @ApiPropertyOptional({ enum: Object.values(PROMOTION_ACTIVATION_MODE) })
  @IsOptional()
  @IsIn(Object.values(PROMOTION_ACTIVATION_MODE))
  activationMode?: PromotionActivationMode;

  @ApiPropertyOptional({ enum: Object.values(DISCOUNT_TARGET_TYPE) })
  @IsOptional()
  @IsIn(Object.values(DISCOUNT_TARGET_TYPE))
  targetType?: DiscountTargetType;

  @ApiPropertyOptional({ type: [PromotionTargetReferenceDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PromotionTargetReferenceDto)
  targetReferences?: PromotionTargetReferenceDto[];

  @ApiPropertyOptional({ enum: Object.values(DISCOUNT_EFFECT_TYPE) })
  @IsOptional()
  @IsIn(Object.values(DISCOUNT_EFFECT_TYPE))
  effectType?: DiscountEffectType;

  @ApiPropertyOptional({ minimum: 1, maximum: 10000, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(10_000)
  percentageBps?: number | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  fixedAmountInToman?: number | null;

  @ApiPropertyOptional({
    enum: Object.values(FIXED_DISCOUNT_APPLICATION_BASIS),
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsIn(Object.values(FIXED_DISCOUNT_APPLICATION_BASIS))
  applicationBasis?: FixedDiscountApplicationBasis | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  maxDiscountAmountInToman?: number | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  minOrderSubtotalInToman?: number | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  minEligibleQuantity?: number | null;

  @ApiPropertyOptional({
    type: [String],
    enum: CONCRETE_FULFILLMENT_CHANNELS,
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsArray()
  @IsIn(CONCRETE_FULFILLMENT_CHANNELS, { each: true })
  allowedFulfillmentTypes?: PromotionFulfillmentType[] | null;

  @ApiPropertyOptional({ minimum: 0, maximum: 100000 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  priority?: number;

  @ApiPropertyOptional({ enum: Object.values(STACKING_MODE) })
  @IsOptional()
  @IsIn(Object.values(STACKING_MODE))
  stackingMode?: StackingMode;

  @ApiPropertyOptional({ maxLength: 64, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  exclusivityGroup?: string | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  maxTotalApplications?: number | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  maxApplicationsPerCustomer?: number | null;
}

export class UpdateBranchPromotionDto {
  @ApiPropertyOptional({ maxLength: 150 })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name?: string;

  @ApiPropertyOptional({ maxLength: 1000, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(1000)
  description?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  startsAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  endsAt?: string;

  @ApiPropertyOptional({ enum: Object.values(PROMOTION_ACTIVATION_MODE) })
  @IsOptional()
  @IsIn(Object.values(PROMOTION_ACTIVATION_MODE))
  activationMode?: PromotionActivationMode;

  @ApiPropertyOptional({ enum: Object.values(DISCOUNT_TARGET_TYPE) })
  @IsOptional()
  @IsIn(Object.values(DISCOUNT_TARGET_TYPE))
  targetType?: DiscountTargetType;

  @ApiPropertyOptional({ type: [PromotionTargetReferenceDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PromotionTargetReferenceDto)
  targetReferences?: PromotionTargetReferenceDto[];

  @ApiPropertyOptional({ enum: Object.values(DISCOUNT_EFFECT_TYPE) })
  @IsOptional()
  @IsIn(Object.values(DISCOUNT_EFFECT_TYPE))
  effectType?: DiscountEffectType;

  @ApiPropertyOptional({ minimum: 1, maximum: 10000, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(10_000)
  percentageBps?: number | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  fixedAmountInToman?: number | null;

  @ApiPropertyOptional({
    enum: Object.values(FIXED_DISCOUNT_APPLICATION_BASIS),
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsIn(Object.values(FIXED_DISCOUNT_APPLICATION_BASIS))
  applicationBasis?: FixedDiscountApplicationBasis | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  maxDiscountAmountInToman?: number | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  minOrderSubtotalInToman?: number | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  minEligibleQuantity?: number | null;

  @ApiPropertyOptional({
    type: [String],
    enum: CONCRETE_FULFILLMENT_CHANNELS,
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsArray()
  @IsIn(CONCRETE_FULFILLMENT_CHANNELS, { each: true })
  allowedFulfillmentTypes?: PromotionFulfillmentType[] | null;

  @ApiPropertyOptional({ minimum: 0, maximum: 100000 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  priority?: number;

  @ApiPropertyOptional({ enum: Object.values(STACKING_MODE) })
  @IsOptional()
  @IsIn(Object.values(STACKING_MODE))
  stackingMode?: StackingMode;

  @ApiPropertyOptional({ maxLength: 64, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  exclusivityGroup?: string | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  maxTotalApplications?: number | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  maxApplicationsPerCustomer?: number | null;
}

export class ListPromotionsQueryDto extends OffsetPaginationQueryDto {
  @ApiPropertyOptional({ enum: Object.values(PROMOTION_OWNER_TYPE) })
  @IsOptional()
  @IsIn(Object.values(PROMOTION_OWNER_TYPE))
  ownerType?: PromotionOwnerType;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @Transform(({ value }) => {
    if (typeof value !== 'string') {
      return value;
    }
    return value.toLowerCase() === 'null' ? null : value;
  })
  @IsOptional()
  @IsUUID()
  ownerBranchId?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @Transform(({ value }) => {
    if (typeof value !== 'string') {
      return value;
    }
    return value.toLowerCase() === 'null' ? null : value;
  })
  @IsOptional()
  @IsUUID()
  campaignId?: string | null;

  @ApiPropertyOptional({ enum: Object.values(PROMOTION_STATUS) })
  @IsOptional()
  @IsIn(Object.values(PROMOTION_STATUS))
  status?: PromotionStatus;

  @ApiPropertyOptional({ enum: Object.values(PROMOTION_ACTIVATION_MODE) })
  @IsOptional()
  @IsIn(Object.values(PROMOTION_ACTIVATION_MODE))
  activationMode?: PromotionActivationMode;

  @ApiPropertyOptional({ enum: Object.values(DISCOUNT_TARGET_TYPE) })
  @IsOptional()
  @IsIn(Object.values(DISCOUNT_TARGET_TYPE))
  targetType?: DiscountTargetType;

  @ApiPropertyOptional({ maxLength: 150 })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || undefined : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(150)
  search?: string;
}

export class ListBranchPromotionsQueryDto extends OffsetPaginationQueryDto {
  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @Transform(({ value }) => {
    if (typeof value !== 'string') {
      return value;
    }
    return value.toLowerCase() === 'null' ? null : value;
  })
  @IsOptional()
  @IsUUID()
  campaignId?: string | null;

  @ApiPropertyOptional({ enum: Object.values(PROMOTION_STATUS) })
  @IsOptional()
  @IsIn(Object.values(PROMOTION_STATUS))
  status?: PromotionStatus;

  @ApiPropertyOptional({ enum: Object.values(PROMOTION_ACTIVATION_MODE) })
  @IsOptional()
  @IsIn(Object.values(PROMOTION_ACTIVATION_MODE))
  activationMode?: PromotionActivationMode;

  @ApiPropertyOptional({ enum: Object.values(DISCOUNT_TARGET_TYPE) })
  @IsOptional()
  @IsIn(Object.values(DISCOUNT_TARGET_TYPE))
  targetType?: DiscountTargetType;

  @ApiPropertyOptional({ maxLength: 150 })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || undefined : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(150)
  search?: string;
}
