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
import {
  PROMOTION_REPOSITORY_PORT,
  type PromotionRepository,
} from '../../ports/promotion.repository.port.js';
import type { PromotionReadModel } from '../../read-models/promotion.read-model.js';
import { transitionPromotionStatus } from '../promotion-lifecycle.helper.js';
import { ArchivePromotionCommand } from './archive-promotion.command.js';

@CommandHandler(ArchivePromotionCommand)
export class ArchivePromotionHandler
  implements ICommandHandler<ArchivePromotionCommand, PromotionReadModel>
{
  constructor(
    @Inject(PROMOTION_AUTHORIZATION_PORT)
    private readonly authorizationPort: PromotionAuthorizationPort,
    @Inject(PROMOTION_REPOSITORY_PORT)
    private readonly promotionRepository: PromotionRepository,
    @Inject(CAMPAIGN_REPOSITORY_PORT)
    private readonly campaignRepository: CampaignRepository,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: ArchivePromotionCommand): Promise<PromotionReadModel> {
    return transitionPromotionStatus({
      ...command.input,
      action: 'archived',
      transition: (promotion, now) => promotion.archive(now),
      authorizationPort: this.authorizationPort,
      promotionRepository: this.promotionRepository,
      campaignRepository: this.campaignRepository,
      clock: this.clock,
      logger: this.logger,
    });
  }
}
