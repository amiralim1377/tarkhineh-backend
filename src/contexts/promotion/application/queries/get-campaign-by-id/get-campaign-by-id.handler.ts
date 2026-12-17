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
import type { CampaignReadModel } from '../../read-models/campaign.read-model.js';
import { GetCampaignByIdQuery } from './get-campaign-by-id.query.js';

@QueryHandler(GetCampaignByIdQuery)
export class GetCampaignByIdHandler
  implements IQueryHandler<GetCampaignByIdQuery, CampaignReadModel>
{
  constructor(
    @Inject(PROMOTION_AUTHORIZATION_PORT)
    private readonly authorizationPort: PromotionAuthorizationPort,
    @Inject(CAMPAIGN_REPOSITORY_PORT)
    private readonly campaignRepository: CampaignRepository,
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  async execute(query: GetCampaignByIdQuery): Promise<CampaignReadModel> {
    const { actorUserId, organizationId, campaignId } = query.input;

    const campaign = await this.campaignRepository.findById(
      organizationId,
      campaignId,
    );
    if (!campaign) {
      throw new CampaignNotFoundError(campaignId);
    }

    const allowed = await this.authorizationPort.canReadResource({
      actorUserId,
      organizationId: campaign.organizationId,
      ownerBranchId: campaign.ownerBranchId,
      resource: 'CAMPAIGN',
    });
    if (!allowed) {
      throw new PromotionForbiddenError(
        'Actor is not authorized to view this campaign.',
      );
    }

    return PromotionReadModelMapper.toCampaignReadModel(
      campaign,
      this.clock.now(),
    );
  }
}
