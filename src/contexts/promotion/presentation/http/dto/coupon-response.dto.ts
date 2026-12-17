import { ApiProperty } from '@nestjs/swagger';
import type { PaginatedResult } from '../../../../../shared/application/pagination/contracts/pagination.contract.js';
import { PaginationResponseDto } from '../../../../../shared/presentation/http/dto/pagination-response.dto.js';
import type { GetCouponUsageQueryResult } from '../../../application/queries/get-coupon-usage/get-coupon-usage.query.js';
import type {
  CouponReadModel,
  CouponUsageRecordReadModel,
  CouponUsageSummaryReadModel,
} from '../../../application/read-models/coupon.read-model.js';
import type { CouponStatus } from '../../../domain/types/coupon-status.type.js';
import type { CouponUsageStatus } from '../../../domain/types/coupon-usage-status.type.js';
import type { PromotionOwnerType } from '../../../domain/types/owner-type.type.js';
import type { ScheduleStatus } from '../../../domain/types/schedule-status.type.js';

export class CouponResponseDto {
  @ApiProperty()
  readonly id: string;

  @ApiProperty()
  readonly organizationId: string;

  @ApiProperty()
  readonly promotionId: string;

  @ApiProperty()
  readonly ownerType: PromotionOwnerType;

  @ApiProperty({ nullable: true })
  readonly ownerBranchId: string | null;

  @ApiProperty({ nullable: true })
  readonly branchId: string | null;

  @ApiProperty()
  readonly code: string;

  @ApiProperty()
  readonly status: CouponStatus;

  @ApiProperty({ nullable: true })
  readonly startsAt: Date | null;

  @ApiProperty({ nullable: true })
  readonly endsAt: Date | null;

  @ApiProperty({ nullable: true })
  readonly scheduleStatus: ScheduleStatus | null;

  @ApiProperty({ nullable: true })
  readonly maxTotalUses: number | null;

  @ApiProperty({ nullable: true })
  readonly maxUsesPerCustomer: number | null;

  @ApiProperty()
  readonly reservedCount: number;

  @ApiProperty()
  readonly redeemedCount: number;

  @ApiProperty({ nullable: true })
  readonly remainingTotalUses: number | null;

  @ApiProperty()
  readonly version: number;

  @ApiProperty({ nullable: true })
  readonly createdByUserId: string | null;

  @ApiProperty()
  readonly createdAt: Date;

  @ApiProperty()
  readonly updatedAt: Date;

  constructor(coupon: CouponReadModel) {
    this.id = coupon.id;
    this.organizationId = coupon.organizationId;
    this.promotionId = coupon.promotionId;
    this.ownerType = coupon.ownerType;
    this.ownerBranchId = coupon.ownerBranchId;
    this.branchId = coupon.branchId;
    this.code = coupon.code;
    this.status = coupon.status;
    this.startsAt = coupon.startsAt;
    this.endsAt = coupon.endsAt;
    this.scheduleStatus = coupon.scheduleStatus;
    this.maxTotalUses = coupon.maxTotalUses;
    this.maxUsesPerCustomer = coupon.maxUsesPerCustomer;
    this.reservedCount = coupon.reservedCount;
    this.redeemedCount = coupon.redeemedCount;
    this.remainingTotalUses = coupon.remainingTotalUses;
    this.version = coupon.version;
    this.createdByUserId = coupon.createdByUserId;
    this.createdAt = coupon.createdAt;
    this.updatedAt = coupon.updatedAt;
  }

  static from(coupon: CouponReadModel): CouponResponseDto {
    return new CouponResponseDto(coupon);
  }
}

export class ListCouponsResponseDto {
  @ApiProperty({ type: [CouponResponseDto] })
  readonly items: CouponResponseDto[];

  @ApiProperty({ type: PaginationResponseDto })
  readonly pagination: PaginationResponseDto;

  constructor(result: PaginatedResult<CouponReadModel>) {
    this.items = result.items.map((item) => CouponResponseDto.from(item));
    this.pagination = new PaginationResponseDto(result.pagination);
  }

  static from(
    result: PaginatedResult<CouponReadModel>,
  ): ListCouponsResponseDto {
    return new ListCouponsResponseDto(result);
  }
}

export class CouponUsageRecordResponseDto {
  @ApiProperty()
  readonly id: string;

  @ApiProperty()
  readonly couponId: string;

  @ApiProperty()
  readonly promotionId: string;

  @ApiProperty()
  readonly branchId: string;

  @ApiProperty({ nullable: true })
  readonly customerId: string | null;

  @ApiProperty()
  readonly reservationKey: string;

  @ApiProperty()
  readonly referenceType: string;

  @ApiProperty({ nullable: true })
  readonly referenceId: string | null;

  @ApiProperty()
  readonly status: CouponUsageStatus;

  @ApiProperty()
  readonly reservedAt: Date;

  @ApiProperty()
  readonly expiresAt: Date;

  @ApiProperty({ nullable: true })
  readonly redeemedAt: Date | null;

  @ApiProperty({ nullable: true })
  readonly releasedAt: Date | null;

  @ApiProperty({ nullable: true })
  readonly releaseReason: string | null;

  @ApiProperty({ nullable: true })
  readonly discountAmountInToman: number | null;

  constructor(record: CouponUsageRecordReadModel) {
    this.id = record.id;
    this.couponId = record.couponId;
    this.promotionId = record.promotionId;
    this.branchId = record.branchId;
    this.customerId = record.customerId;
    this.reservationKey = record.reservationKey;
    this.referenceType = record.referenceType;
    this.referenceId = record.referenceId;
    this.status = record.status;
    this.reservedAt = record.reservedAt;
    this.expiresAt = record.expiresAt;
    this.redeemedAt = record.redeemedAt;
    this.releasedAt = record.releasedAt;
    this.releaseReason = record.releaseReason;
    this.discountAmountInToman = record.discountAmountInToman;
  }

  static from(
    record: CouponUsageRecordReadModel,
  ): CouponUsageRecordResponseDto {
    return new CouponUsageRecordResponseDto(record);
  }
}

export class CouponUsageSummaryResponseDto {
  @ApiProperty()
  readonly couponId: string;

  @ApiProperty()
  readonly promotionId: string;

  @ApiProperty()
  readonly code: string;

  @ApiProperty({ nullable: true })
  readonly maxTotalUses: number | null;

  @ApiProperty({ nullable: true })
  readonly maxUsesPerCustomer: number | null;

  @ApiProperty()
  readonly reservedCount: number;

  @ApiProperty()
  readonly redeemedCount: number;

  @ApiProperty()
  readonly releasedCount: number;

  @ApiProperty()
  readonly expiredCount: number;

  @ApiProperty({ nullable: true })
  readonly remainingTotalUses: number | null;

  @ApiProperty()
  readonly totalDiscountGrantedInToman: number;

  constructor(summary: CouponUsageSummaryReadModel) {
    this.couponId = summary.couponId;
    this.promotionId = summary.promotionId;
    this.code = summary.code;
    this.maxTotalUses = summary.maxTotalUses;
    this.maxUsesPerCustomer = summary.maxUsesPerCustomer;
    this.reservedCount = summary.reservedCount;
    this.redeemedCount = summary.redeemedCount;
    this.releasedCount = summary.releasedCount;
    this.expiredCount = summary.expiredCount;
    this.remainingTotalUses = summary.remainingTotalUses;
    this.totalDiscountGrantedInToman = summary.totalDiscountGrantedInToman;
  }
}

export class CouponUsagePaginatedResponseDto {
  @ApiProperty({ type: [CouponUsageRecordResponseDto] })
  readonly items: CouponUsageRecordResponseDto[];

  @ApiProperty({ type: PaginationResponseDto })
  readonly pagination: PaginationResponseDto;

  constructor(result: PaginatedResult<CouponUsageRecordReadModel>) {
    this.items = result.items.map((item) =>
      CouponUsageRecordResponseDto.from(item),
    );
    this.pagination = new PaginationResponseDto(result.pagination);
  }
}

export class CouponUsageResponseDto {
  @ApiProperty({ type: CouponResponseDto })
  readonly coupon: CouponResponseDto;

  @ApiProperty({ type: CouponUsageSummaryResponseDto })
  readonly summary: CouponUsageSummaryResponseDto;

  @ApiProperty({ type: CouponUsagePaginatedResponseDto })
  readonly usages: CouponUsagePaginatedResponseDto;

  constructor(result: GetCouponUsageQueryResult) {
    this.coupon = CouponResponseDto.from(result.coupon);
    this.summary = new CouponUsageSummaryResponseDto(result.summary);
    this.usages = new CouponUsagePaginatedResponseDto(result.usages);
  }

  static from(result: GetCouponUsageQueryResult): CouponUsageResponseDto {
    return new CouponUsageResponseDto(result);
  }
}
