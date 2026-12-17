export interface GetCampaignByIdQueryInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly campaignId: string;
}

export class GetCampaignByIdQuery {
  constructor(readonly input: GetCampaignByIdQueryInput) {}
}
