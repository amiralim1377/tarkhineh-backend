import type { PromotionUsage as PrismaPromotionUsageModel } from '../../../../../generated/prisma/client.js';
import {
  PromotionUsage,
  type PromotionUsageStatus,
} from '../../../domain/entities/promotion-usage.entity.js';
import type { PromotionUsageActivationChannel } from '../../../domain/types/promotion-usage-activation-channel.type.js';
import { toOptionalSafeInteger } from './prisma-promotion.mapper.js';

export class PrismaPromotionUsageMapper {
  static toDomain(record: PrismaPromotionUsageModel): PromotionUsage {
    return PromotionUsage.reconstitute({
      id: record.id,
      organizationId: record.organizationId,
      branchId: record.branchId,
      promotionId: record.promotionId,
      activationChannel:
        record.activationChannel as PromotionUsageActivationChannel,
      couponId: record.couponId,
      customerId: record.customerId,
      reservationKey: record.reservationKey,
      referenceType: record.referenceType,
      referenceId: record.referenceId,
      status: record.status as PromotionUsageStatus,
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
