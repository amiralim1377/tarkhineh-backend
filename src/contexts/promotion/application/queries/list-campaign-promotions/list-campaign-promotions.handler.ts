import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import {
  CLOCK,
  type Clock,
} from '../../../../../shared/application/ports/clock.port.js';
import { CampaignNotFoundError } from '../../errors/campaign-not-found.error.js';
import { PromotionForbiddenError } from '../../errors/promotion-forbidden.error.js';
import { PromotionReadModelMapper } from '../../mappers/promotion-read-model.mapper.js';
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
import { ListCampaignPromotionsQuery } from './list-campaign-promotions.query.js';

@QueryHandler(ListCampaignPromotionsQuery)
export class ListCampaignPromotionsHandler
  implements
    IQueryHandler<ListCampaignPromotionsQuery, readonly PromotionReadModel[]>
{
  constructor(
    @Inject(PROMOTION_AUTHORIZATION_PORT)
    private readonly authorizationPort: PromotionAuthorizationPort,
    @Inject(CAMPAIGN_REPOSITORY_PORT)
    private readonly campaignRepository: CampaignRepository,
    @Inject(PROMOTION_REPOSITORY_PORT)
    private readonly promotionRepository: PromotionRepository,
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  async execute(
    query: ListCampaignPromotionsQuery,
  ): Promise<readonly PromotionReadModel[]> {
    const { actorUserId, organizationId, campaignId } = query.input;

    const campaign = await this.campaignRepository.findById(
      organizationId,
      campaignId,
    );
    if (!campaign) {
      throw new CampaignNotFoundError(campaignId);
    }

    const canReadCampaign = await this.authorizationPort.canReadResource({
      actorUserId,
      organizationId: campaign.organizationId,
      ownerBranchId: campaign.ownerBranchId,
      resource: 'CAMPAIGN',
    });
    const canReadPromotion = await this.authorizationPort.canReadResource({
      actorUserId,
      organizationId: campaign.organizationId,
      ownerBranchId: campaign.ownerBranchId,
      resource: 'PROMOTION',
    });

    if (!canReadCampaign || !canReadPromotion) {
      throw new PromotionForbiddenError(
        'Actor is not authorized to view promotions for this campaign.',
      );
    }

    const promotions = await this.promotionRepository.findAttachedToCampaign(
      campaign.organizationId,
      campaign.id,
    );

    const now = this.clock.now();
    return promotions.map((promotion) =>
      PromotionReadModelMapper.toPromotionReadModel(promotion, now, campaign),
    );
  }
}
