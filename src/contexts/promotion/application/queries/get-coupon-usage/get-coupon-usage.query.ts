import type { PaginatedResult } from '../../../../../shared/application/pagination/contracts/pagination.contract.js';
import type { CouponUsageStatus } from '../../../domain/types/coupon-usage-status.type.js';
import type {
  CouponReadModel,
  CouponUsageRecordReadModel,
  CouponUsageSummaryReadModel,
} from '../../read-models/coupon.read-model.js';

export interface GetCouponUsageQueryInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly couponId: string;
  readonly status?: CouponUsageStatus;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface GetCouponUsageQueryResult {
  readonly coupon: CouponReadModel;
  readonly summary: CouponUsageSummaryReadModel;
  readonly usages: PaginatedResult<CouponUsageRecordReadModel>;
}

export class GetCouponUsageQuery {
  constructor(readonly input: GetCouponUsageQueryInput) {}
}
