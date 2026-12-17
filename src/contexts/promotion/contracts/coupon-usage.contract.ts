import type { CouponUsageStatus } from '../domain/types/coupon-usage-status.type.js';
import type { EligibilityRejectionReason } from '../domain/types/eligibility-rejection-reason.type.js';

export const PROMOTION_COUPON_USAGE_SERVICE = Symbol(
  'PROMOTION_COUPON_USAGE_SERVICE',
);

export interface ValidateCouponCodeContractInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly code: string;
  readonly customerId: string | null;
  readonly evaluatedAt?: Date;
}

export interface ValidateCouponCodeContractResult {
  readonly normalizedCode: string | null;
  readonly isValid: boolean;
  readonly couponId: string | null;
  readonly promotionId: string | null;
  readonly rejectionReason: EligibilityRejectionReason | null;
}

export interface ReserveCouponUsagesContractInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly couponCodes: readonly string[];
  readonly customerId: string | null;
  readonly reservationKey: string;
  readonly referenceType: string;
  readonly referenceId?: string | null;
  readonly ttlSeconds?: number;
  readonly now?: Date;
}

export interface ReservedCouponUsageContractView {
  readonly usageId: string;
  readonly couponId: string;
  readonly promotionId: string;
  readonly code: string;
  readonly status: CouponUsageStatus;
  readonly reservedAt: Date;
  readonly expiresAt: Date;
}

export interface ConfirmCouponRedemptionsContractInput {
  readonly organizationId: string;
  readonly reservationKey: string;
  readonly referenceId?: string | null;
  readonly discountAmountsByCouponId?: Readonly<Record<string, number>>;
  readonly now?: Date;
}

export interface ReleaseCouponReservationsContractInput {
  readonly organizationId: string;
  readonly reservationKey: string;
  readonly reason?: string | null;
  readonly now?: Date;
}

export interface PromotionCouponUsageService {
  validateCouponCode(
    input: ValidateCouponCodeContractInput,
  ): Promise<ValidateCouponCodeContractResult>;

  reserveCouponUsages(
    input: ReserveCouponUsagesContractInput,
  ): Promise<readonly ReservedCouponUsageContractView[]>;

  confirmCouponRedemptions(
    input: ConfirmCouponRedemptionsContractInput,
  ): Promise<readonly ReservedCouponUsageContractView[]>;

  releaseCouponReservations(
    input: ReleaseCouponReservationsContractInput,
  ): Promise<readonly ReservedCouponUsageContractView[]>;

  expireStaleReservations(now?: Date): Promise<number>;
}
