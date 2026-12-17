import type { CouponStatus } from '../../domain/types/coupon-status.type.js';
import type { CouponUsageStatus } from '../../domain/types/coupon-usage-status.type.js';
import type { PromotionOwnerType } from '../../domain/types/owner-type.type.js';
import type { ScheduleStatus } from '../../domain/types/schedule-status.type.js';

export interface CouponReadModel {
  readonly id: string;
  readonly organizationId: string;
  readonly promotionId: string;
  readonly ownerType: PromotionOwnerType;
  readonly ownerBranchId: string | null;
  readonly branchId: string | null;
  readonly code: string;
  readonly status: CouponStatus;
  readonly startsAt: Date | null;
  readonly endsAt: Date | null;
  readonly scheduleStatus: ScheduleStatus | null;
  readonly maxTotalUses: number | null;
  readonly maxUsesPerCustomer: number | null;
  readonly reservedCount: number;
  readonly redeemedCount: number;
  readonly remainingTotalUses: number | null;
  readonly version: number;
  readonly createdByUserId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CouponUsageRecordReadModel {
  readonly id: string;
  readonly couponId: string;
  readonly promotionId: string;
  readonly branchId: string;
  readonly customerId: string | null;
  readonly reservationKey: string;
  readonly referenceType: string;
  readonly referenceId: string | null;
  readonly status: CouponUsageStatus;
  readonly reservedAt: Date;
  readonly expiresAt: Date;
  readonly redeemedAt: Date | null;
  readonly releasedAt: Date | null;
  readonly releaseReason: string | null;
  readonly discountAmountInToman: number | null;
}

export interface CouponUsageSummaryReadModel {
  readonly couponId: string;
  readonly promotionId: string;
  readonly code: string;
  readonly maxTotalUses: number | null;
  readonly maxUsesPerCustomer: number | null;
  readonly reservedCount: number;
  readonly redeemedCount: number;
  readonly releasedCount: number;
  readonly expiredCount: number;
  readonly remainingTotalUses: number | null;
  readonly totalDiscountGrantedInToman: number;
}
