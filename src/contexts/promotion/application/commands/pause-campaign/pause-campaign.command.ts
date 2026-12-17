import type { CampaignLifecycleCommandInput } from '../enable-campaign/enable-campaign.command.js';

export class PauseCampaignCommand {
  constructor(readonly input: CampaignLifecycleCommandInput) {}
}
