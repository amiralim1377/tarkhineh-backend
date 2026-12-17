import type { CouponUsage } from '../../domain/entities/coupon-usage.entity.js';
import type { CouponUsageStatus } from '../../domain/types/coupon-usage-status.type.js';

export const COUPON_USAGE_REPOSITORY_PORT = Symbol(
  'COUPON_USAGE_REPOSITORY_PORT',
);

export interface ReserveCouponTransactionItem {
  readonly couponId: string;
  readonly promotionId: string;
  readonly branchId: string;
  readonly customerId: string | null;
  readonly reservationKey: string;
  readonly referenceType: string;
  readonly referenceId: string | null;
  readonly expiresAt: Date;
}

export interface CouponUsageSummaryMetrics {
  readonly couponId: string;
  readonly reservedCount: number;
  readonly redeemedCount: number;
  readonly releasedCount: number;
  readonly expiredCount: number;
  readonly totalDiscountGrantedInToman: number;
}

export interface CouponUsageRepository {
  countActiveCustomerUsageForCoupons(input: {
    readonly organizationId: string;
    readonly customerId: string;
    readonly couponIds: readonly string[];
    readonly now: Date;
  }): Promise<ReadonlyMap<string, number>>;

  countActiveCustomerUsageForPromotions(input: {
    readonly organizationId: string;
    readonly customerId: string;
    readonly promotionIds: readonly string[];
    readonly now: Date;
  }): Promise<ReadonlyMap<string, number>>;

  reserveCouponsAtomically(input: {
    readonly organizationId: string;
    readonly items: readonly ReserveCouponTransactionItem[];
    readonly now: Date;
  }): Promise<readonly CouponUsage[]>;

  confirmRedemptionsAtomically(input: {
    readonly organizationId: string;
    readonly reservationKey: string;
    readonly referenceId?: string | null;
    readonly discountAmountsByCouponId?: Readonly<Record<string, number>>;
    readonly now: Date;
  }): Promise<readonly CouponUsage[]>;

  releaseReservationsAtomically(input: {
    readonly organizationId: string;
    readonly reservationKey: string;
    readonly reason?: string | null;
    readonly now: Date;
  }): Promise<readonly CouponUsage[]>;

  expireStaleReservations(now: Date): Promise<number>;

  findSummaryByCouponId(
    organizationId: string,
    couponId: string,
  ): Promise<CouponUsageSummaryMetrics>;

  findRecordsPageByCouponId(input: {
    readonly organizationId: string;
    readonly couponId: string;
    readonly status?: CouponUsageStatus;
    readonly offset: number;
    readonly limit: number;
  }): Promise<{
    readonly items: readonly CouponUsage[];
    readonly totalItems: number;
  }>;
}
