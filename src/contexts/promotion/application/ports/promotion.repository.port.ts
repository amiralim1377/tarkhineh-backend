import type { Promotion } from '../../domain/entities/promotion.entity.js';
import type { PromotionActivationMode } from '../../domain/types/activation-mode.type.js';
import type { DiscountTargetType } from '../../domain/types/discount-target-type.type.js';
import type { PromotionOwnerType } from '../../domain/types/owner-type.type.js';
import type { PromotionStatus } from '../../domain/types/promotion-status.type.js';

export const PROMOTION_REPOSITORY_PORT = Symbol('PROMOTION_REPOSITORY_PORT');

export interface FindPromotionsPageInput {
  readonly organizationId: string;
  readonly ownerType?: PromotionOwnerType;
  readonly ownerBranchId?: string | null;
  readonly campaignId?: string | null;
  readonly status?: PromotionStatus;
  readonly activationMode?: PromotionActivationMode;
  readonly targetType?: DiscountTargetType;
  readonly search?: string;
  readonly offset: number;
  readonly limit: number;
}

export interface PromotionRepository {
  save(promotion: Promotion): Promise<void>;

  update(promotion: Promotion): Promise<void>;

  findById(
    organizationId: string,
    promotionId: string,
  ): Promise<Promotion | null>;

  findByIds(
    organizationId: string,
    promotionIds: readonly string[],
  ): Promise<ReadonlyMap<string, Promotion>>;

  findAttachedToCampaign(
    organizationId: string,
    campaignId: string,
  ): Promise<readonly Promotion[]>;

  findActiveAutomaticCandidatesForBranch(input: {
    readonly organizationId: string;
    readonly branchId: string;
    readonly now: Date;
  }): Promise<readonly Promotion[]>;

  findPage(input: FindPromotionsPageInput): Promise<{
    readonly items: readonly Promotion[];
    readonly totalItems: number;
  }>;
}
