import type { Campaign } from '../../domain/entities/campaign.js';
import type { Coupon } from '../../domain/entities/coupon.js';
import type { Promotion } from '../../domain/entities/promotion.js';

export const PROMOTION_UNIT_OF_WORK = Symbol('PROMOTION_UNIT_OF_WORK');

export interface PromotionCampaignTransactionPort {
  findAndLockCampaign(
    organizationId: string,
    campaignId: string,
  ): Promise<Campaign | null>;

  updateCampaign(campaign: Campaign): Promise<void>;
}

export interface PromotionMutationPort {
  findAndLockPromotion(
    organizationId: string,
    promotionId: string,
  ): Promise<Promotion | null>;

  findAndLockAttachedPromotions(
    organizationId: string,
    campaignId: string,
  ): Promise<readonly Promotion[]>;

  reconcilePromotionCountersFromLedger(
    organizationId: string,
    promotionId: string,
    now: Date,
  ): Promise<Promotion | null>;

  savePromotion(promotion: Promotion): Promise<void>;

  updatePromotion(promotion: Promotion): Promise<void>;
}

export interface CouponMutationPort {
  findAndLockCouponsByPromotionId(
    organizationId: string,
    promotionId: string,
  ): Promise<readonly Coupon[]>;

  findAndLockCoupon(
    organizationId: string,
    couponId: string,
  ): Promise<Coupon | null>;

  reconcileCouponCountersFromLedger(
    organizationId: string,
    couponId: string,
    now: Date,
  ): Promise<Coupon | null>;

  saveCoupon(coupon: Coupon): Promise<void>;

  updateCoupon(coupon: Coupon): Promise<void>;
}

export interface PromotionUnitOfWorkContext {
  readonly campaignRepository: PromotionCampaignTransactionPort;
  readonly promotionRepository: PromotionMutationPort;
  readonly couponRepository: CouponMutationPort;
}

export interface PromotionUnitOfWork {
  execute<T>(
    operation: (context: PromotionUnitOfWorkContext) => Promise<T>,
  ): Promise<T>;
}
