export interface ListCampaignPromotionsQueryInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly campaignId: string;
}

export class ListCampaignPromotionsQuery {
  constructor(readonly input: ListCampaignPromotionsQueryInput) {}
}
