import type { Coupon } from '../../domain/entities/coupon.entity.js';
import type { CouponStatus } from '../../domain/types/coupon-status.type.js';
import type { PromotionOwnerType } from '../../domain/types/owner-type.type.js';

export const COUPON_REPOSITORY_PORT = Symbol('COUPON_REPOSITORY_PORT');

export interface FindCouponsPageInput {
  readonly organizationId: string;
  readonly promotionId?: string;
  readonly ownerType?: PromotionOwnerType;
  readonly ownerBranchId?: string | null;
  readonly branchId?: string | null;
  readonly status?: CouponStatus;
  readonly search?: string;
  readonly offset: number;
  readonly limit: number;
}

export interface CouponRepository {
  save(coupon: Coupon): Promise<void>;

  update(coupon: Coupon): Promise<void>;

  findById(organizationId: string, couponId: string): Promise<Coupon | null>;

  findByPromotionId(
    organizationId: string,
    promotionId: string,
  ): Promise<readonly Coupon[]>;

  findMatchingCodesForBranch(input: {
    readonly organizationId: string;
    readonly branchId: string;
    readonly normalizedCodes: readonly string[];
  }): Promise<readonly Coupon[]>;

  findPage(input: FindCouponsPageInput): Promise<{
    readonly items: readonly Coupon[];
    readonly totalItems: number;
  }>;
}
