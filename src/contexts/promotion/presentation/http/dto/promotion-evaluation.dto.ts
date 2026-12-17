import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import type { PreviewPromotionEvaluationResult } from '../../../application/queries/preview-promotion-evaluation/preview-promotion-evaluation.query.js';
import type {
  CouponEvaluationOutcomeView,
  PromotionDiscountInstruction,
} from '../../../contracts/promotion-evaluation.contract.js';
import type { DiscountEffectType } from '../../../domain/types/discount-effect-type.type.js';
import type { DiscountTargetType } from '../../../domain/types/discount-target-type.type.js';
import type { FixedDiscountApplicationBasis } from '../../../domain/types/fixed-discount-application-basis.type.js';
import {
  PROMOTION_FULFILLMENT_TYPE,
  type PromotionFulfillmentType,
} from '../../../domain/types/fulfillment-channel.type.js';
import type { StackingMode } from '../../../domain/types/stacking-mode.type.js';

export class PromotionEvaluationLineDto {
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

export class PreviewPromotionEvaluationDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  branchId!: string;

  @ApiPropertyOptional({
    enum: Object.values(PROMOTION_FULFILLMENT_TYPE),
    default: PROMOTION_FULFILLMENT_TYPE.UNSPECIFIED,
  })
  @IsOptional()
  @IsIn(Object.values(PROMOTION_FULFILLMENT_TYPE))
  fulfillmentType?: PromotionFulfillmentType;

  @ApiPropertyOptional({ type: [String], example: ['SUMMER20'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  couponCodes?: string[];

  @ApiProperty({ type: [PromotionEvaluationLineDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PromotionEvaluationLineDto)
  items!: PromotionEvaluationLineDto[];
}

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

  @ApiPropertyOptional({ type: [PromotionEvaluationLineDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PromotionEvaluationLineDto)
  items?: PromotionEvaluationLineDto[];
}

export class PromotionDiscountInstructionResponseDto {
  @ApiProperty()
  readonly promotionId: string;

  @ApiProperty()
  readonly promotionName: string;

  @ApiProperty({ enum: ['AUTOMATIC', 'COUPON'] })
  readonly activationChannel: 'AUTOMATIC' | 'COUPON';

  @ApiProperty({ nullable: true })
  readonly couponId: string | null;

  @ApiProperty({ nullable: true })
  readonly couponCode: string | null;

  @ApiProperty()
  readonly targetType: DiscountTargetType;

  @ApiProperty({ type: [String] })
  readonly eligibleBranchMenuItemIds: readonly string[];

  @ApiProperty()
  readonly effectType: DiscountEffectType;

  @ApiProperty({ nullable: true })
  readonly percentageBps: number | null;

  @ApiProperty({ nullable: true })
  readonly fixedAmountInToman: number | null;

  @ApiProperty({ nullable: true })
  readonly applicationBasis: FixedDiscountApplicationBasis | null;

  @ApiProperty({ nullable: true })
  readonly maxDiscountAmountInToman: number | null;

  @ApiProperty()
  readonly priority: number;

  @ApiProperty()
  readonly stackingMode: StackingMode;

  @ApiProperty({ nullable: true })
  readonly exclusivityGroup: string | null;

  constructor(instruction: PromotionDiscountInstruction) {
    this.promotionId = instruction.promotionId;
    this.promotionName = instruction.promotionName;
    this.activationChannel = instruction.activationChannel;
    this.couponId = instruction.couponId;
    this.couponCode = instruction.couponCode;
    this.targetType = instruction.targetType;
    this.eligibleBranchMenuItemIds = [...instruction.eligibleBranchMenuItemIds];
    this.effectType = instruction.effectType;
    this.percentageBps = instruction.percentageBps;
    this.fixedAmountInToman = instruction.fixedAmountInToman;
    this.applicationBasis = instruction.applicationBasis;
    this.maxDiscountAmountInToman = instruction.maxDiscountAmountInToman;
    this.priority = instruction.priority;
    this.stackingMode = instruction.stackingMode;
    this.exclusivityGroup = instruction.exclusivityGroup;
  }

  static from(
    instruction: PromotionDiscountInstruction,
  ): PromotionDiscountInstructionResponseDto {
    return new PromotionDiscountInstructionResponseDto(instruction);
  }
}

export class CouponEvaluationOutcomeResponseDto {
  @ApiProperty()
  readonly submittedCode: string;

  @ApiProperty({ nullable: true })
  readonly normalizedCode: string | null;

  @ApiProperty({ nullable: true })
  readonly couponId: string | null;

  @ApiProperty({ nullable: true })
  readonly promotionId: string | null;

  @ApiProperty()
  readonly isValid: boolean;

  @ApiProperty()
  readonly applied: boolean;

  @ApiProperty()
  readonly deduplicatedWithAutomatic: boolean;

  @ApiProperty({ nullable: true })
  readonly rejectionReason: string | null;

  constructor(outcome: CouponEvaluationOutcomeView) {
    this.submittedCode = outcome.submittedCode;
    this.normalizedCode = outcome.normalizedCode;
    this.couponId = outcome.couponId;
    this.promotionId = outcome.promotionId;
    this.isValid = outcome.isValid;
    this.applied = outcome.applied;
    this.deduplicatedWithAutomatic = outcome.deduplicatedWithAutomatic;
    this.rejectionReason = outcome.rejectionReason;
  }

  static from(
    outcome: CouponEvaluationOutcomeView,
  ): CouponEvaluationOutcomeResponseDto {
    return new CouponEvaluationOutcomeResponseDto(outcome);
  }
}

export class PromotionEvaluationResponseDto {
  @ApiProperty()
  readonly evaluatedAt: Date;

  @ApiProperty()
  readonly organizationId: string;

  @ApiProperty()
  readonly branchId: string;

  @ApiProperty({ type: [PromotionDiscountInstructionResponseDto] })
  readonly eligibleDiscounts: PromotionDiscountInstructionResponseDto[];

  @ApiProperty({ type: [CouponEvaluationOutcomeResponseDto] })
  readonly couponOutcomes: CouponEvaluationOutcomeResponseDto[];

  constructor(result: PreviewPromotionEvaluationResult) {
    this.evaluatedAt = result.evaluatedAt;
    this.organizationId = result.organizationId;
    this.branchId = result.branchId;
    this.eligibleDiscounts = result.eligibleDiscounts.map((instruction) =>
      PromotionDiscountInstructionResponseDto.from(instruction),
    );
    this.couponOutcomes = result.couponOutcomes.map((outcome) =>
      CouponEvaluationOutcomeResponseDto.from(outcome),
    );
  }

  static from(
    result: PreviewPromotionEvaluationResult,
  ): PromotionEvaluationResponseDto {
    return new PromotionEvaluationResponseDto(result);
  }
}

export class CouponValidationResponseDto {
  @ApiProperty()
  readonly evaluatedAt: Date;

  @ApiProperty()
  readonly organizationId: string;

  @ApiProperty()
  readonly branchId: string;

  @ApiProperty({ type: CouponEvaluationOutcomeResponseDto })
  readonly coupon: CouponEvaluationOutcomeResponseDto;

  @ApiProperty({
    type: PromotionDiscountInstructionResponseDto,
    nullable: true,
  })
  readonly discountInstruction: PromotionDiscountInstructionResponseDto | null;

  constructor(
    result: PreviewPromotionEvaluationResult,
    outcome: CouponEvaluationOutcomeView,
    instruction: PromotionDiscountInstruction | null,
  ) {
    this.evaluatedAt = result.evaluatedAt;
    this.organizationId = result.organizationId;
    this.branchId = result.branchId;
    this.coupon = CouponEvaluationOutcomeResponseDto.from(outcome);
    this.discountInstruction = instruction
      ? PromotionDiscountInstructionResponseDto.from(instruction)
      : null;
  }
}
