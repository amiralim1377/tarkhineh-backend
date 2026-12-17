import type { CampaignReadModel } from '../../read-models/campaign.read-model.js';
import type { PromotionReadModel } from '../../read-models/promotion.read-model.js';

export interface DetachPromotionFromCampaignCommandInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly campaignId: string;
  readonly promotionId: string;
}

export interface DetachPromotionFromCampaignResult {
  readonly campaign: CampaignReadModel;
  readonly promotion: PromotionReadModel;
}

export class DetachPromotionFromCampaignCommand {
  constructor(readonly input: DetachPromotionFromCampaignCommandInput) {}
}
