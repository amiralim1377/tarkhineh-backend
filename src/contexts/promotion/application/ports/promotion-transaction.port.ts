import type { Campaign } from '../../domain/entities/campaign.entity.js';
import type { Coupon } from '../../domain/entities/coupon.entity.js';
import type { Promotion } from '../../domain/entities/promotion.entity.js';

export const PROMOTION_TRANSACTION_RUNNER = Symbol(
  'PROMOTION_TRANSACTION_RUNNER',
);

export interface PromotionMutationTransaction {
  findAndLockCampaign(
    organizationId: string,
    campaignId: string,
  ): Promise<Campaign | null>;

  findAndLockPromotion(
    organizationId: string,
    promotionId: string,
  ): Promise<Promotion | null>;

  findAndLockAttachedPromotions(
    organizationId: string,
    campaignId: string,
  ): Promise<readonly Promotion[]>;

  findAndLockCouponsByPromotionId(
    organizationId: string,
    promotionId: string,
  ): Promise<readonly Coupon[]>;

  findAndLockCoupon(
    organizationId: string,
    couponId: string,
  ): Promise<Coupon | null>;

  reconcilePromotionCountersFromLedger(
    organizationId: string,
    promotionId: string,
    now: Date,
  ): Promise<Promotion | null>;

  reconcileCouponCountersFromLedger(
    organizationId: string,
    couponId: string,
    now: Date,
  ): Promise<Coupon | null>;

  savePromotion(promotion: Promotion): Promise<void>;

  updatePromotion(promotion: Promotion): Promise<void>;

  updateCampaign(campaign: Campaign): Promise<void>;

  saveCoupon(coupon: Coupon): Promise<void>;

  updateCoupon(coupon: Coupon): Promise<void>;
}

export interface PromotionTransactionRunner {
  run<T>(
    work: (tx: PromotionMutationTransaction) => Promise<T>,
  ): Promise<T>;
}
