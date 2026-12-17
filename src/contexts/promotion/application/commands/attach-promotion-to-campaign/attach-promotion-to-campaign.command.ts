import type { CampaignReadModel } from '../../read-models/campaign.read-model.js';
import type { PromotionReadModel } from '../../read-models/promotion.read-model.js';

export interface AttachPromotionToCampaignCommandInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly campaignId: string;
  readonly promotionId: string;
}

export interface AttachPromotionToCampaignResult {
  readonly campaign: CampaignReadModel;
  readonly promotion: PromotionReadModel;
}

export class AttachPromotionToCampaignCommand {
  constructor(readonly input: AttachPromotionToCampaignCommandInput) {}
}
