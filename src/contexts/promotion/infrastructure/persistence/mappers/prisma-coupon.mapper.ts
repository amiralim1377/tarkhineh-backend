import type { Coupon as PrismaCouponModel } from '../../../../../generated/prisma/client.js';
import { Coupon } from '../../../domain/entities/coupon.entity.js';
import type { CouponStatus } from '../../../domain/types/coupon-status.type.js';
import type { PromotionOwnerType } from '../../../domain/types/owner-type.type.js';

export class PrismaCouponMapper {
  static toDomain(record: PrismaCouponModel): Coupon {
    return Coupon.reconstitute({
      id: record.id,
      organizationId: record.organizationId,
      promotionId: record.promotionId,
      ownerType: record.ownerType as PromotionOwnerType,
      ownerBranchId: record.ownerBranchId,
      branchId: record.branchId,
      code: record.code,
      status: record.status as CouponStatus,
      startsAt: record.startsAt,
      endsAt: record.endsAt,
      maxTotalUses: record.maxTotalUses,
      maxUsesPerCustomer: record.maxUsesPerCustomer,
      reservedCount: record.reservedCount,
      redeemedCount: record.redeemedCount,
      version: record.version,
      createdByUserId: record.createdByUserId,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });
  }
}
