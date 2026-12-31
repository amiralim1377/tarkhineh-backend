import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { OffsetPaginationQueryDto } from '../../../../../shared/presentation/http/dto/offset-pagination-query.dto.js';
import {
  BRANCH_ELIGIBILITY_MODE,
  MERCHANT_ACCOUNT_ENVIRONMENT,
  MERCHANT_ACCOUNT_STATUS,
  PAYMENT_STATUS,
  REFUND_STATUS,
  ROUTING_SELECTION_MODE,
  type BranchEligibilityMode,
  type MerchantAccountEnvironment,
  type MerchantAccountStatus,
  type PaymentStatus,
  type RefundStatus,
  type RoutingSelectionMode,
} from '../../../domain/types/payment.types.js';

export class InitiatePaymentRequestDto {
  @ApiPropertyOptional({
    description:
      'Optional customer-selected eligible merchant account ID. Omit for automatic routing. Client-supplied payment amounts are forbidden.',
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  selectedMerchantAccountId?: string;

  @ApiPropertyOptional({
    description:
      'When using automatic routing, allow automatic fallback after definitive non-settlement failure (default: true).',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  allowAutomaticFallback?: boolean;
}

export class CancelPaymentRequestDto {
  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class TargetPaymentAttemptRequestDto {
  @ApiPropertyOptional({
    description:
      'Optional specific PaymentAttempt ID to target instead of the active/latest attempt.',
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  attemptId?: string;
}

export class CreateMerchantAccountRequestDto {
  @ApiProperty({ example: 'FAKE' })
  @IsString()
  @Matches(/^[A-Z][A-Z0-9_]{1,31}$/)
  provider!: string;

  @ApiProperty({ maxLength: 120 })
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  displayName!: string;

  @ApiProperty({ enum: MERCHANT_ACCOUNT_ENVIRONMENT })
  @IsEnum(MERCHANT_ACCOUNT_ENVIRONMENT)
  environment!: MerchantAccountEnvironment;

  @ApiProperty({
    description:
      'Logical allowlisted reference mapped strictly to PAYMENT_CREDENTIAL_<REF> env var. Never pass plaintext secret values.',
    example: 'ORG_DEFAULT_FAKE',
  })
  @IsString()
  @Matches(/^[A-Z][A-Z0-9_]{2,63}$/)
  credentialSecretRef!: string;

  @ApiPropertyOptional({
    enum: BRANCH_ELIGIBILITY_MODE,
    default: BRANCH_ELIGIBILITY_MODE.ALL_BRANCHES,
  })
  @IsOptional()
  @IsEnum(BRANCH_ELIGIBILITY_MODE)
  branchEligibilityMode?: BranchEligibilityMode;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  allowedBranchIds?: string[];

  @ApiPropertyOptional({
    enum: MERCHANT_ACCOUNT_STATUS,
    default: MERCHANT_ACCOUNT_STATUS.ACTIVE,
  })
  @IsOptional()
  @IsEnum(MERCHANT_ACCOUNT_STATUS)
  status?: MerchantAccountStatus;
}

export class UpdateMerchantAccountRequestDto {
  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  displayName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z][A-Z0-9_]{2,63}$/)
  credentialSecretRef?: string;

  @ApiPropertyOptional({
    description:
      'Increments activeCredentialVersion so new attempts use newly provisioned versioned credentials while historical attempts retain their pinned version.',
  })
  @IsOptional()
  @IsBoolean()
  rotateCredentialVersion?: boolean;

  @ApiPropertyOptional({ enum: BRANCH_ELIGIBILITY_MODE })
  @IsOptional()
  @IsEnum(BRANCH_ELIGIBILITY_MODE)
  branchEligibilityMode?: BranchEligibilityMode;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  allowedBranchIds?: string[];

  @ApiPropertyOptional({ enum: MERCHANT_ACCOUNT_STATUS })
  @IsOptional()
  @IsEnum(MERCHANT_ACCOUNT_STATUS)
  status?: MerchantAccountStatus;
}

export class RoutingEntryRequestDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  merchantAccountId!: string;

  @ApiProperty({ minimum: 0, maximum: 10000 })
  @IsInt()
  @Min(0)
  @Max(10_000)
  priority!: number;

  @ApiProperty()
  @IsBoolean()
  customerSelectable!: boolean;

  @ApiProperty()
  @IsBoolean()
  automaticEligible!: boolean;

  @ApiProperty()
  @IsBoolean()
  enabled!: boolean;
}

export class ConfigureOrganizationRoutingRequestDto {
  @ApiProperty({ enum: ROUTING_SELECTION_MODE })
  @IsEnum(ROUTING_SELECTION_MODE)
  selectionMode!: RoutingSelectionMode;

  @ApiProperty({ type: [RoutingEntryRequestDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RoutingEntryRequestDto)
  entries!: RoutingEntryRequestDto[];
}

export class ConfigureBranchRoutingRequestDto {
  @ApiProperty({ enum: ['INHERIT', 'OVERRIDE'] })
  @IsEnum(['INHERIT', 'OVERRIDE'])
  configurationMode!: 'INHERIT' | 'OVERRIDE';

  @ApiProperty({ enum: ROUTING_SELECTION_MODE })
  @IsEnum(ROUTING_SELECTION_MODE)
  selectionMode!: RoutingSelectionMode;

  @ApiProperty({ type: [RoutingEntryRequestDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RoutingEntryRequestDto)
  entries!: RoutingEntryRequestDto[];
}

export class RequestRefundRequestDto {
  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  amountInToman!: number;

  @ApiPropertyOptional({
    description:
      'Optional EXCESS_SETTLED attempt ID when requesting a manual refund against an excess capture (Bucket 2). Omit for normal Payment refunds against the authoritative settlement (Bucket 1).',
    maxLength: 128,
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  paymentAttemptId?: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class ApproveRefundRequestDto {
  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class RefundReasonRequestDto {
  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class RequiredRefundReasonRequestDto {
  @ApiProperty({ maxLength: 500 })
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reason!: string;
}

export class CompleteManualRefundRequestDto {
  @ApiProperty({ maxLength: 191 })
  @IsString()
  @MinLength(1)
  @MaxLength(191)
  manualReference!: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ListPaymentsQueryDto extends OffsetPaginationQueryDto {
  @ApiPropertyOptional({ enum: PAYMENT_STATUS })
  @IsOptional()
  @IsEnum(PAYMENT_STATUS)
  status?: PaymentStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  branchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  orderId?: string;
}

export class ListRefundsQueryDto extends OffsetPaginationQueryDto {
  @ApiPropertyOptional({ enum: REFUND_STATUS })
  @IsOptional()
  @IsEnum(REFUND_STATUS)
  status?: RefundStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  branchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  paymentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  orderId?: string;
}
