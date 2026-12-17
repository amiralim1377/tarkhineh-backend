import type { CouponUsage } from '../../domain/entities/coupon-usage.entity.js';
import type { PromotionUsage } from '../../domain/entities/promotion-usage.entity.js';
import type { CouponUsageStatus } from '../../domain/types/coupon-usage-status.type.js';
import type { PromotionUsageActivationChannel } from '../../domain/types/promotion-usage-activation-channel.type.js';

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

export interface ReservePromotionApplicationTransactionItem {
  readonly promotionId: string;
  readonly activationChannel: PromotionUsageActivationChannel;
  readonly normalizedCouponCode?: string | null;
  readonly discountAmountInToman?: number | null;
}

export interface ReserveUsagesTransactionInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly customerId: string | null;
  readonly reservationKey: string;
  readonly referenceType: string;
  readonly referenceId: string | null;
  readonly applications: readonly ReservePromotionApplicationTransactionItem[];
  readonly expiresAt: Date;
  readonly now: Date;
}

export interface ReserveUsagesTransactionResult {
  readonly promotionUsages: readonly PromotionUsage[];
  readonly couponUsages: readonly CouponUsage[];
}

export interface CouponUsageSummaryMetrics {
  readonly couponId: string;
  readonly reservedCount: number;
  readonly redeemedCount: number;
  readonly releasedCount: number;
  readonly expiredCount: number;
  readonly totalDiscountGrantedInToman: number;
}

export interface PromotionUsageSummaryMetrics {
  readonly promotionId: string;
  readonly reservedCount: number;
  readonly redeemedCount: number;
  readonly releasedCount: number;
  readonly expiredCount: number;
  readonly totalDiscountGrantedInToman: number;
}

export interface CouponUsageRepository {
  countActiveTotalUsageForCoupons(input: {
    readonly organizationId: string;
    readonly couponIds: readonly string[];
    readonly now: Date;
  }): Promise<ReadonlyMap<string, number>>;

  countActiveCustomerUsageForCoupons(input: {
    readonly organizationId: string;
    readonly customerId: string;
    readonly couponIds: readonly string[];
    readonly now: Date;
  }): Promise<ReadonlyMap<string, number>>;

  countActiveTotalUsageForPromotions(input: {
    readonly organizationId: string;
    readonly promotionIds: readonly string[];
    readonly now: Date;
  }): Promise<ReadonlyMap<string, number>>;

  countActiveCustomerUsageForPromotions(input: {
    readonly organizationId: string;
    readonly customerId: string;
    readonly promotionIds: readonly string[];
    readonly now: Date;
  }): Promise<ReadonlyMap<string, number>>;

  reserveUsagesAtomically(
    input: ReserveUsagesTransactionInput,
  ): Promise<ReserveUsagesTransactionResult>;

  reserveCouponsAtomically(input: {
    readonly organizationId: string;
    readonly items: readonly ReserveCouponTransactionItem[];
    readonly now: Date;
  }): Promise<readonly CouponUsage[]>;

  confirmRedemptionsAtomically(input: {
    readonly organizationId: string;
    readonly reservationKey: string;
    readonly customerId?: string | null;
    readonly referenceId?: string | null;
    readonly discountAmountsByPromotionId?: Readonly<Record<string, number>>;
    readonly discountAmountsByCouponId?: Readonly<Record<string, number>>;
    readonly now: Date;
  }): Promise<readonly CouponUsage[]>;

  confirmAllRedemptionsAtomically(input: {
    readonly organizationId: string;
    readonly reservationKey: string;
    readonly customerId?: string | null;
    readonly referenceId?: string | null;
    readonly discountAmountsByPromotionId?: Readonly<Record<string, number>>;
    readonly discountAmountsByCouponId?: Readonly<Record<string, number>>;
    readonly now: Date;
  }): Promise<ReserveUsagesTransactionResult>;

  releaseReservationsAtomically(input: {
    readonly organizationId: string;
    readonly reservationKey: string;
    readonly customerId?: string | null;
    readonly reason?: string | null;
    readonly now: Date;
  }): Promise<readonly CouponUsage[]>;

  releaseAllReservationsAtomically(input: {
    readonly organizationId: string;
    readonly reservationKey: string;
    readonly customerId?: string | null;
    readonly reason?: string | null;
    readonly now: Date;
  }): Promise<ReserveUsagesTransactionResult>;

  expireStaleReservations(now: Date, batchSize?: number): Promise<number>;

  findSummaryByCouponId(
    organizationId: string,
    couponId: string,
  ): Promise<CouponUsageSummaryMetrics>;

  findSummaryByPromotionId(
    organizationId: string,
    promotionId: string,
  ): Promise<PromotionUsageSummaryMetrics>;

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
