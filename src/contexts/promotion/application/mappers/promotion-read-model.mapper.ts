import type { Campaign } from '../../domain/entities/campaign.entity.js';
import type { CouponUsage } from '../../domain/entities/coupon-usage.entity.js';
import type { Coupon } from '../../domain/entities/coupon.entity.js';
import type { PromotionUsage } from '../../domain/entities/promotion-usage.entity.js';
import type { Promotion } from '../../domain/entities/promotion.entity.js';
import type { ReservedCouponUsageContractView } from '../../contracts/coupon-usage.contract.js';
import type { ReservedPromotionUsageContractView } from '../../contracts/promotion-usage.contract.js';
import type { CampaignReadModel } from '../read-models/campaign.read-model.js';
import type {
  CouponReadModel,
  CouponUsageRecordReadModel,
} from '../read-models/coupon.read-model.js';
import type { PromotionReadModel } from '../read-models/promotion.read-model.js';

export class PromotionReadModelMapper {
  static toCampaignReadModel(
    campaign: Campaign,
    now: Date,
  ): CampaignReadModel {
    return {
      id: campaign.id,
      organizationId: campaign.organizationId,
      ownerType: campaign.ownerType,
      ownerBranchId: campaign.ownerBranchId,
      name: campaign.name,
      description: campaign.description,
      scopeType: campaign.scope.scopeType,
      selectedBranchIds: campaign.scope.selectedBranchIds,
      startsAt: campaign.schedule.startsAt,
      endsAt: campaign.schedule.endsAt,
      status: campaign.status,
      scheduleStatus: campaign.deriveScheduleStatusAt(now),
      isOperational: campaign.isOperationalAt(now),
      version: campaign.version,
      createdByUserId: campaign.createdByUserId,
      createdAt: campaign.createdAt,
      updatedAt: campaign.updatedAt,
    };
  }

  static toPromotionReadModel(
    promotion: Promotion,
    now: Date,
    parentCampaign?: Campaign | null,
  ): PromotionReadModel {
    const scheduleStatus = promotion.deriveScheduleStatusAt(now);
    const isSelfOperational =
      promotion.isEnabled() && scheduleStatus === 'ACTIVE';
    const isOperational =
      isSelfOperational &&
      (promotion.campaignId === null ||
        (parentCampaign !== undefined &&
          parentCampaign !== null &&
          parentCampaign.isOperationalAt(now)));

    return {
      id: promotion.id,
      organizationId: promotion.organizationId,
      ownerType: promotion.ownerType,
      ownerBranchId: promotion.ownerBranchId,
      campaignId: promotion.campaignId,
      name: promotion.name,
      description: promotion.description,
      scopeType: promotion.scope.scopeType,
      selectedBranchIds: promotion.scope.selectedBranchIds,
      startsAt: promotion.schedule.startsAt,
      endsAt: promotion.schedule.endsAt,
      status: promotion.status,
      scheduleStatus,
      isOperational,
      activationMode: promotion.activationMode,
      targetType: promotion.target.targetType,
      targetReferences: promotion.target.references.map((ref) => ({
        referenceType: ref.referenceType,
        referenceId: ref.referenceId,
      })),
      effectType: promotion.effect.effectType,
      percentageBps: promotion.effect.percentageBps,
      fixedAmountInToman: promotion.effect.fixedAmount?.amountInToman ?? null,
      applicationBasis: promotion.effect.applicationBasis,
      maxDiscountAmountInToman:
        promotion.effect.maxDiscountAmount?.amountInToman ?? null,
      minOrderSubtotalInToman:
        promotion.eligibility.minOrderSubtotal?.amountInToman ?? null,
      minEligibleQuantity: promotion.eligibility.minEligibleQuantity,
      allowedFulfillmentTypes: promotion.eligibility.allowedFulfillmentTypes,
      priority: promotion.stacking.priority,
      stackingMode: promotion.stacking.stackingMode,
      exclusivityGroup: promotion.stacking.exclusivityGroup,
      maxTotalApplications: promotion.maxTotalApplications,
      maxApplicationsPerCustomer: promotion.maxApplicationsPerCustomer,
      reservedCount: promotion.reservedCount,
      redeemedCount: promotion.redeemedCount,
      version: promotion.version,
      createdByUserId: promotion.createdByUserId,
      createdAt: promotion.createdAt,
      updatedAt: promotion.updatedAt,
    };
  }

  static toCouponReadModel(coupon: Coupon, now: Date): CouponReadModel {
    const remainingTotalUses =
      coupon.maxTotalUses === null
        ? null
        : Math.max(
            0,
            coupon.maxTotalUses - (coupon.reservedCount + coupon.redeemedCount),
          );

    return {
      id: coupon.id,
      organizationId: coupon.organizationId,
      promotionId: coupon.promotionId,
      ownerType: coupon.ownerType,
      ownerBranchId: coupon.ownerBranchId,
      branchId: coupon.branchId,
      code: coupon.code.value,
      status: coupon.status,
      startsAt: coupon.schedule?.startsAt ?? null,
      endsAt: coupon.schedule?.endsAt ?? null,
      scheduleStatus: coupon.schedule?.deriveStatusAt(now) ?? null,
      maxTotalUses: coupon.maxTotalUses,
      maxUsesPerCustomer: coupon.maxUsesPerCustomer,
      reservedCount: coupon.reservedCount,
      redeemedCount: coupon.redeemedCount,
      remainingTotalUses,
      version: coupon.version,
      createdByUserId: coupon.createdByUserId,
      createdAt: coupon.createdAt,
      updatedAt: coupon.updatedAt,
    };
  }

  static toCouponUsageRecordReadModel(
    usage: CouponUsage,
  ): CouponUsageRecordReadModel {
    return {
      id: usage.id,
      couponId: usage.couponId,
      promotionId: usage.promotionId,
      branchId: usage.branchId,
      customerId: usage.customerId,
      reservationKey: usage.reservationKey,
      referenceType: usage.referenceType,
      referenceId: usage.referenceId,
      status: usage.status,
      reservedAt: usage.reservedAt,
      expiresAt: usage.expiresAt,
      redeemedAt: usage.redeemedAt,
      releasedAt: usage.releasedAt,
      releaseReason: usage.releaseReason,
      discountAmountInToman: usage.discountAmount?.amountInToman ?? null,
    };
  }

  static toReservedCouponUsageContractView(
    usage: CouponUsage,
    code: string,
  ): ReservedCouponUsageContractView {
    return {
      usageId: usage.id,
      couponId: usage.couponId,
      promotionId: usage.promotionId,
      code,
      status: usage.status,
      reservedAt: usage.reservedAt,
      expiresAt: usage.expiresAt,
    };
  }

  static toReservedPromotionUsageContractView(
    usage: PromotionUsage,
  ): ReservedPromotionUsageContractView {
    return {
      usageId: usage.id,
      promotionId: usage.promotionId,
      activationChannel: usage.activationChannel,
      couponId: usage.couponId,
      status: usage.status,
      reservedAt: usage.reservedAt,
      expiresAt: usage.expiresAt,
    };
  }
}
