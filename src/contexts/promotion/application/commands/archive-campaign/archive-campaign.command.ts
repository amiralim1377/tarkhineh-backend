import type { CampaignLifecycleCommandInput } from '../enable-campaign/enable-campaign.command.js';

export class ArchiveCampaignCommand {
  constructor(readonly input: CampaignLifecycleCommandInput) {}
}
