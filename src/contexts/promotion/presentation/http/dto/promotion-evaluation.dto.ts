import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import type { PublicCouponPromotionSummary } from '../../../contracts/promotion-usage.contract.js';
import type { DiscountEffectType } from '../../../domain/types/discount-effect-type.type.js';
import type { DiscountTargetType } from '../../../domain/types/discount-target-type.type.js';
import type { FixedDiscountApplicationBasis } from '../../../domain/types/fixed-discount-application-basis.type.js';
import {
  PROMOTION_FULFILLMENT_TYPE,
  type PromotionFulfillmentType,
} from '../../../domain/types/fulfillment-channel.type.js';
import type { PublicCouponRejectionReason } from '../../../domain/policies/public-coupon-rejection.policy.js';

export class ValidateCouponRequestDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  branchId!: string;

  @ApiProperty({ example: 'SUMMER20', maxLength: 64 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  code!: string;

  @ApiPropertyOptional({
    enum: Object.values(PROMOTION_FULFILLMENT_TYPE),
    default: PROMOTION_FULFILLMENT_TYPE.UNSPECIFIED,
  })
  @IsOptional()
  @IsIn(Object.values(PROMOTION_FULFILLMENT_TYPE))
  fulfillmentType?: PromotionFulfillmentType;
}

export class PublicCouponPromotionSummaryResponseDto {
  @ApiProperty()
  readonly title: string;

  @ApiProperty({ nullable: true })
  readonly description: string | null;

  @ApiProperty()
  readonly targetType: DiscountTargetType;

  @ApiProperty()
  readonly effectType: DiscountEffectType;

  @ApiProperty({ nullable: true })
  readonly percentageBps: number | null;

  @ApiProperty({ nullable: true })
  readonly fixedAmountInToman: number | null;

  @ApiProperty({ nullable: true })
  readonly applicationBasis: FixedDiscountApplicationBasis | null;

  @ApiProperty({ nullable: true })
  readonly minOrderSubtotalInToman: number | null;

  @ApiProperty({ nullable: true })
  readonly minEligibleQuantity: number | null;

  @ApiProperty({ nullable: true, type: [String] })
  readonly allowedFulfillmentTypes: PromotionFulfillmentType[] | null;

  constructor(summary: PublicCouponPromotionSummary) {
    this.title = summary.title;
    this.description = summary.description;
    this.targetType = summary.targetType;
    this.effectType = summary.effectType;
    this.percentageBps = summary.percentageBps;
    this.fixedAmountInToman = summary.fixedAmountInToman;
    this.applicationBasis = summary.applicationBasis;
    this.minOrderSubtotalInToman = summary.minOrderSubtotalInToman;
    this.minEligibleQuantity = summary.minEligibleQuantity;
    this.allowedFulfillmentTypes = summary.allowedFulfillmentTypes
      ? [...summary.allowedFulfillmentTypes]
      : null;
  }

  static from(
    summary: PublicCouponPromotionSummary,
  ): PublicCouponPromotionSummaryResponseDto {
    return new PublicCouponPromotionSummaryResponseDto(summary);
  }
}

export class CouponValidationResponseDto {
  @ApiProperty()
  readonly evaluatedAt: Date;

  @ApiProperty()
  readonly branchId: string;

  @ApiProperty()
  readonly isValid: boolean;

  @ApiProperty({ nullable: true })
  readonly normalizedCode: string | null;

  @ApiProperty({ nullable: true })
  readonly rejectionReason: PublicCouponRejectionReason | null;

  @ApiProperty({
    type: PublicCouponPromotionSummaryResponseDto,
    nullable: true,
  })
  readonly promotion: PublicCouponPromotionSummaryResponseDto | null;

  constructor(input: {
    readonly evaluatedAt: Date;
    readonly branchId: string;
    readonly isValid: boolean;
    readonly normalizedCode: string | null;
    readonly rejectionReason: PublicCouponRejectionReason | null;
    readonly promotionSummary: PublicCouponPromotionSummary | null;
  }) {
    this.evaluatedAt = input.evaluatedAt;
    this.branchId = input.branchId;
    this.isValid = input.isValid;
    this.normalizedCode = input.normalizedCode;
    this.rejectionReason = input.rejectionReason;
    this.promotion = input.promotionSummary
      ? PublicCouponPromotionSummaryResponseDto.from(input.promotionSummary)
      : null;
  }
}
