import { ApiProperty } from '@nestjs/swagger';
import type { PaginatedResult } from '../../../../../shared/application/pagination/contracts/pagination.contract.js';
import { PaginationResponseDto } from '../../../../../shared/presentation/http/dto/pagination-response.dto.js';
import type {
  PromotionReadModel,
  PromotionTargetReferenceReadModel,
} from '../../../application/read-models/promotion.read-model.js';
import type { PromotionActivationMode } from '../../../domain/types/activation-mode.type.js';
import type { DiscountEffectType } from '../../../domain/types/discount-effect-type.type.js';
import type { DiscountTargetReferenceType } from '../../../domain/types/discount-target-reference-type.type.js';
import type { DiscountTargetType } from '../../../domain/types/discount-target-type.type.js';
import type { ExecutionScopeType } from '../../../domain/types/execution-scope-type.type.js';
import type { FixedDiscountApplicationBasis } from '../../../domain/types/fixed-discount-application-basis.type.js';
import type { PromotionFulfillmentType } from '../../../domain/types/fulfillment-channel.type.js';
import type { PromotionOwnerType } from '../../../domain/types/owner-type.type.js';
import type { PromotionStatus } from '../../../domain/types/promotion-status.type.js';
import type { ScheduleStatus } from '../../../domain/types/schedule-status.type.js';
import type { StackingMode } from '../../../domain/types/stacking-mode.type.js';

export class PromotionTargetReferenceResponseDto {
  @ApiProperty()
  readonly referenceType: DiscountTargetReferenceType;

  @ApiProperty()
  readonly referenceId: string;

  constructor(ref: PromotionTargetReferenceReadModel) {
    this.referenceType = ref.referenceType;
    this.referenceId = ref.referenceId;
  }

  static from(
    ref: PromotionTargetReferenceReadModel,
  ): PromotionTargetReferenceResponseDto {
    return new PromotionTargetReferenceResponseDto(ref);
  }
}

export class PromotionResponseDto {
  @ApiProperty()
  readonly id: string;

  @ApiProperty()
  readonly organizationId: string;

  @ApiProperty()
  readonly ownerType: PromotionOwnerType;

  @ApiProperty({ nullable: true })
  readonly ownerBranchId: string | null;

  @ApiProperty({ nullable: true })
  readonly campaignId: string | null;

  @ApiProperty()
  readonly name: string;

  @ApiProperty({ nullable: true })
  readonly description: string | null;

  @ApiProperty()
  readonly scopeType: ExecutionScopeType;

  @ApiProperty({ type: [String] })
  readonly selectedBranchIds: readonly string[];

  @ApiProperty()
  readonly startsAt: Date;

  @ApiProperty()
  readonly endsAt: Date;

  @ApiProperty()
  readonly status: PromotionStatus;

  @ApiProperty()
  readonly scheduleStatus: ScheduleStatus;

  @ApiProperty()
  readonly isOperational: boolean;

  @ApiProperty()
  readonly activationMode: PromotionActivationMode;

  @ApiProperty()
  readonly targetType: DiscountTargetType;

  @ApiProperty({ type: [PromotionTargetReferenceResponseDto] })
  readonly targetReferences: PromotionTargetReferenceResponseDto[];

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

  @ApiProperty({ nullable: true })
  readonly minOrderSubtotalInToman: number | null;

  @ApiProperty({ nullable: true })
  readonly minEligibleQuantity: number | null;

  @ApiProperty({ type: [String], nullable: true })
  readonly allowedFulfillmentTypes: readonly PromotionFulfillmentType[] | null;

  @ApiProperty()
  readonly priority: number;

  @ApiProperty()
  readonly stackingMode: StackingMode;

  @ApiProperty({ nullable: true })
  readonly exclusivityGroup: string | null;

  @ApiProperty({ nullable: true })
  readonly maxTotalApplications: number | null;

  @ApiProperty({ nullable: true })
  readonly maxApplicationsPerCustomer: number | null;

  @ApiProperty()
  readonly reservedCount: number;

  @ApiProperty()
  readonly redeemedCount: number;

  @ApiProperty()
  readonly version: number;

  @ApiProperty({ nullable: true })
  readonly createdByUserId: string | null;

  @ApiProperty()
  readonly createdAt: Date;

  @ApiProperty()
  readonly updatedAt: Date;

  constructor(promotion: PromotionReadModel) {
    this.id = promotion.id;
    this.organizationId = promotion.organizationId;
    this.ownerType = promotion.ownerType;
    this.ownerBranchId = promotion.ownerBranchId;
    this.campaignId = promotion.campaignId;
    this.name = promotion.name;
    this.description = promotion.description;
    this.scopeType = promotion.scopeType;
    this.selectedBranchIds = [...promotion.selectedBranchIds];
    this.startsAt = promotion.startsAt;
    this.endsAt = promotion.endsAt;
    this.status = promotion.status;
    this.scheduleStatus = promotion.scheduleStatus;
    this.isOperational = promotion.isOperational;
    this.activationMode = promotion.activationMode;
    this.targetType = promotion.targetType;
    this.targetReferences = promotion.targetReferences.map((ref) =>
      PromotionTargetReferenceResponseDto.from(ref),
    );
    this.effectType = promotion.effectType;
    this.percentageBps = promotion.percentageBps;
    this.fixedAmountInToman = promotion.fixedAmountInToman;
    this.applicationBasis = promotion.applicationBasis;
    this.maxDiscountAmountInToman = promotion.maxDiscountAmountInToman;
    this.minOrderSubtotalInToman = promotion.minOrderSubtotalInToman;
    this.minEligibleQuantity = promotion.minEligibleQuantity;
    this.allowedFulfillmentTypes = promotion.allowedFulfillmentTypes
      ? [...promotion.allowedFulfillmentTypes]
      : null;
    this.priority = promotion.priority;
    this.stackingMode = promotion.stackingMode;
    this.exclusivityGroup = promotion.exclusivityGroup;
    this.maxTotalApplications = promotion.maxTotalApplications;
    this.maxApplicationsPerCustomer = promotion.maxApplicationsPerCustomer;
    this.reservedCount = promotion.reservedCount;
    this.redeemedCount = promotion.redeemedCount;
    this.version = promotion.version;
    this.createdByUserId = promotion.createdByUserId;
    this.createdAt = promotion.createdAt;
    this.updatedAt = promotion.updatedAt;
  }

  static from(promotion: PromotionReadModel): PromotionResponseDto {
    return new PromotionResponseDto(promotion);
  }
}

export class ListPromotionsResponseDto {
  @ApiProperty({ type: [PromotionResponseDto] })
  readonly items: PromotionResponseDto[];

  @ApiProperty({ type: PaginationResponseDto })
  readonly pagination: PaginationResponseDto;

  constructor(result: PaginatedResult<PromotionReadModel>) {
    this.items = result.items.map((item) => PromotionResponseDto.from(item));
    this.pagination = new PaginationResponseDto(result.pagination);
  }

  static from(
    result: PaginatedResult<PromotionReadModel>,
  ): ListPromotionsResponseDto {
    return new ListPromotionsResponseDto(result);
  }
}
