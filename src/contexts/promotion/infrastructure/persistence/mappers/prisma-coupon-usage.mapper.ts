import type { CouponUsage as PrismaCouponUsageModel } from '../../../../../generated/prisma/client.js';
import { CouponUsage } from '../../../domain/entities/coupon-usage.entity.js';
import type { CouponUsageStatus } from '../../../domain/types/coupon-usage-status.type.js';
import { toOptionalSafeInteger } from './prisma-promotion.mapper.js';

export class PrismaCouponUsageMapper {
  static toDomain(record: PrismaCouponUsageModel): CouponUsage {
    return CouponUsage.reconstitute({
      id: record.id,
      organizationId: record.organizationId,
      branchId: record.branchId,
      promotionId: record.promotionId,
      couponId: record.couponId,
      customerId: record.customerId,
      reservationKey: record.reservationKey,
      referenceType: record.referenceType,
      referenceId: record.referenceId,
      status: record.status as CouponUsageStatus,
      reservedAt: record.reservedAt,
      expiresAt: record.expiresAt,
      redeemedAt: record.redeemedAt,
      releasedAt: record.releasedAt,
      releaseReason: record.releaseReason,
      discountAmountInToman: toOptionalSafeInteger(
        record.discountAmountInToman,
        'discountAmountInToman',
      ),
    });
  }
}
