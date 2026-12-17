import type { CouponStatus } from '../../../domain/types/coupon-status.type.js';
import type { PromotionOwnerType } from '../../../domain/types/owner-type.type.js';

export interface ListCouponsQueryInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly promotionId?: string;
  readonly ownerType?: PromotionOwnerType;
  readonly ownerBranchId?: string | null;
  readonly branchId?: string | null;
  readonly status?: CouponStatus;
  readonly search?: string;
  readonly page?: number;
  readonly pageSize?: number;
}

export class ListCouponsQuery {
  constructor(readonly input: ListCouponsQueryInput) {}
}
