import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  CLOCK,
  type Clock,
} from '../../../../../shared/application/ports/clock.port.js';
import {
  LOGGER_PORT,
  type LoggerPort,
} from '../../../../../shared/application/ports/logger.port.js';
import {
  CAMPAIGN_REPOSITORY_PORT,
  type CampaignRepository,
} from '../../ports/campaign.repository.port.js';
import {
  PROMOTION_AUTHORIZATION_PORT,
  type PromotionAuthorizationPort,
} from '../../ports/promotion-authorization.port.js';
import type { CampaignReadModel } from '../../read-models/campaign.read-model.js';
import { transitionCampaignStatus } from '../campaign-lifecycle.helper.js';
import { ArchiveCampaignCommand } from './archive-campaign.command.js';

@CommandHandler(ArchiveCampaignCommand)
export class ArchiveCampaignHandler
  implements ICommandHandler<ArchiveCampaignCommand, CampaignReadModel>
{
  constructor(
    @Inject(PROMOTION_AUTHORIZATION_PORT)
    private readonly authorizationPort: PromotionAuthorizationPort,
    @Inject(CAMPAIGN_REPOSITORY_PORT)
    private readonly campaignRepository: CampaignRepository,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: ArchiveCampaignCommand): Promise<CampaignReadModel> {
    return transitionCampaignStatus({
      ...command.input,
      action: 'archived',
      transition: (campaign, now) => campaign.archive(now),
      authorizationPort: this.authorizationPort,
      campaignRepository: this.campaignRepository,
      clock: this.clock,
      logger: this.logger,
    });
  }
}
