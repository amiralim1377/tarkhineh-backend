import type { Campaign } from '../../domain/entities/campaign.js';
import type { CampaignStatus } from '../../domain/types/campaign-status.type.js';
import type { PromotionOwnerType } from '../../domain/types/owner-type.type.js';

export const CAMPAIGN_REPOSITORY_PORT = Symbol('CAMPAIGN_REPOSITORY_PORT');

export interface FindCampaignsPageInput {
  readonly organizationId: string;
  readonly ownerType?: PromotionOwnerType;
  readonly ownerBranchId?: string | null;
  readonly status?: CampaignStatus;
  readonly search?: string;
  readonly offset: number;
  readonly limit: number;
}

export interface CampaignRepository {
  save(campaign: Campaign): Promise<void>;

  update(campaign: Campaign): Promise<void>;

  findById(
    organizationId: string,
    campaignId: string,
  ): Promise<Campaign | null>;

  findByIds(
    organizationId: string,
    campaignIds: readonly string[],
  ): Promise<ReadonlyMap<string, Campaign>>;

  findPage(input: FindCampaignsPageInput): Promise<{
    readonly items: readonly Campaign[];
    readonly totalItems: number;
  }>;
}
