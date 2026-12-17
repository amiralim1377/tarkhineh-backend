export interface CampaignLifecycleCommandInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly campaignId: string;
}

export class EnableCampaignCommand {
  constructor(readonly input: CampaignLifecycleCommandInput) {}
}
