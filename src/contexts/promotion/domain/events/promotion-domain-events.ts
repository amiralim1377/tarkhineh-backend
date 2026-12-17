import type { ExecutionScopeType } from '../types/execution-scope-type.type.js';
import type { PromotionOwnerType } from '../types/owner-type.type.js';

export interface PromotionDomainEvent {
  readonly eventType: string;
  readonly occurredAt: Date;
  readonly organizationId: string;
}

export interface CampaignCreatedEvent extends PromotionDomainEvent {
  readonly eventType: 'promotion.campaign.created';
  readonly campaignId: string;
  readonly ownerType: PromotionOwnerType;
  readonly ownerBranchId: string | null;
  readonly scopeType: ExecutionScopeType;
}

export interface CampaignEnabledEvent extends PromotionDomainEvent {
  readonly eventType: 'promotion.campaign.enabled';
  readonly campaignId: string;
}

export interface CampaignPausedEvent extends PromotionDomainEvent {
  readonly eventType: 'promotion.campaign.paused';
  readonly campaignId: string;
}

export interface CampaignArchivedEvent extends PromotionDomainEvent {
  readonly eventType: 'promotion.campaign.archived';
  readonly campaignId: string;
}

export interface PromotionCreatedEvent extends PromotionDomainEvent {
  readonly eventType: 'promotion.promotion.created';
  readonly promotionId: string;
  readonly campaignId: string | null;
  readonly ownerType: PromotionOwnerType;
  readonly ownerBranchId: string | null;
}

export interface PromotionEnabledEvent extends PromotionDomainEvent {
  readonly eventType: 'promotion.promotion.enabled';
  readonly promotionId: string;
}

export interface PromotionPausedEvent extends PromotionDomainEvent {
  readonly eventType: 'promotion.promotion.paused';
  readonly promotionId: string;
}

export interface PromotionArchivedEvent extends PromotionDomainEvent {
  readonly eventType: 'promotion.promotion.archived';
  readonly promotionId: string;
}

export interface CouponCreatedEvent extends PromotionDomainEvent {
  readonly eventType: 'promotion.coupon.created';
  readonly couponId: string;
  readonly promotionId: string;
  readonly code: string;
}

export interface CouponReservedEvent extends PromotionDomainEvent {
  readonly eventType: 'promotion.coupon.reserved';
  readonly couponUsageId: string;
  readonly couponId: string;
  readonly promotionId: string;
  readonly branchId: string;
  readonly reservationKey: string;
}

export interface CouponRedeemedEvent extends PromotionDomainEvent {
  readonly eventType: 'promotion.coupon.redeemed';
  readonly couponUsageId: string;
  readonly couponId: string;
  readonly promotionId: string;
  readonly branchId: string;
  readonly reservationKey: string;
}

export interface CouponReservationReleasedEvent extends PromotionDomainEvent {
  readonly eventType: 'promotion.coupon.reservation_released';
  readonly couponUsageId: string;
  readonly couponId: string;
  readonly promotionId: string;
  readonly branchId: string;
  readonly reservationKey: string;
  readonly reason: string | null;
}

export interface PromotionUsageReservedEvent extends PromotionDomainEvent {
  readonly eventType: 'promotion.usage.reserved';
  readonly promotionUsageId: string;
  readonly promotionId: string;
  readonly activationChannel: 'AUTOMATIC' | 'COUPON';
  readonly couponId: string | null;
  readonly branchId: string;
  readonly reservationKey: string;
}

export interface PromotionUsageRedeemedEvent extends PromotionDomainEvent {
  readonly eventType: 'promotion.usage.redeemed';
  readonly promotionUsageId: string;
  readonly promotionId: string;
  readonly activationChannel: 'AUTOMATIC' | 'COUPON';
  readonly couponId: string | null;
  readonly branchId: string;
  readonly reservationKey: string;
}

export interface PromotionUsageReleasedEvent extends PromotionDomainEvent {
  readonly eventType: 'promotion.usage.released';
  readonly promotionUsageId: string;
  readonly promotionId: string;
  readonly branchId: string;
  readonly reservationKey: string;
  readonly reason: string | null;
}
