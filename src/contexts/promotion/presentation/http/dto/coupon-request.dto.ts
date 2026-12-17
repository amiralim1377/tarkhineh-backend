import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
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
} from 'class-validator';
import { OffsetPaginationQueryDto } from '../../../../../shared/presentation/http/dto/offset-pagination-query.dto.js';
import {
  COUPON_STATUS,
  type CouponStatus,
} from '../../../domain/types/coupon-status.type.js';
import {
  COUPON_USAGE_STATUS,
  type CouponUsageStatus,
} from '../../../domain/types/coupon-usage-status.type.js';
import {
  PROMOTION_OWNER_TYPE,
  type PromotionOwnerType,
} from '../../../domain/types/owner-type.type.js';

export class CreateOrganizationCouponDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  promotionId!: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  branchId?: string | null;

  @ApiProperty({ example: 'SUMMER20', maxLength: 32 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  code!: string;

  @ApiPropertyOptional({ enum: ['ENABLED', 'PAUSED'], default: 'ENABLED' })
  @IsOptional()
  @IsIn(['ENABLED', 'PAUSED'])
  status?: 'ENABLED' | 'PAUSED';

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsISO8601()
  startsAt?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsISO8601()
  endsAt?: string | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  maxTotalUses?: number | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  maxUsesPerCustomer?: number | null;
}

export class CreateBranchCouponDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  promotionId!: string;

  @ApiProperty({ example: 'TEHRAN20', maxLength: 32 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  code!: string;

  @ApiPropertyOptional({ enum: ['ENABLED', 'PAUSED'], default: 'ENABLED' })
  @IsOptional()
  @IsIn(['ENABLED', 'PAUSED'])
  status?: 'ENABLED' | 'PAUSED';

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsISO8601()
  startsAt?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsISO8601()
  endsAt?: string | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  maxTotalUses?: number | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  maxUsesPerCustomer?: number | null;
}

export class UpdateCouponDto {
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsISO8601()
  startsAt?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsISO8601()
  endsAt?: string | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  maxTotalUses?: number | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  maxUsesPerCustomer?: number | null;
}

export class ListCouponsQueryDto extends OffsetPaginationQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  promotionId?: string;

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
  branchId?: string | null;

  @ApiPropertyOptional({ enum: Object.values(COUPON_STATUS) })
  @IsOptional()
  @IsIn(Object.values(COUPON_STATUS))
  status?: CouponStatus;

  @ApiPropertyOptional({ maxLength: 64 })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || undefined : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(64)
  search?: string;
}

export class ListBranchCouponsQueryDto extends OffsetPaginationQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  promotionId?: string;

  @ApiPropertyOptional({ enum: Object.values(COUPON_STATUS) })
  @IsOptional()
  @IsIn(Object.values(COUPON_STATUS))
  status?: CouponStatus;

  @ApiPropertyOptional({ maxLength: 64 })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || undefined : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(64)
  search?: string;
}

export class ListCouponUsageQueryDto extends OffsetPaginationQueryDto {
  @ApiPropertyOptional({ enum: Object.values(COUPON_USAGE_STATUS) })
  @IsOptional()
  @IsIn(Object.values(COUPON_USAGE_STATUS))
  status?: CouponUsageStatus;
}
