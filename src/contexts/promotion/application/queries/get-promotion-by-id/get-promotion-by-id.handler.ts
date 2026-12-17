import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import {
  CLOCK,
  type Clock,
} from '../../../../../shared/application/ports/clock.port.js';
import { PromotionForbiddenError } from '../../errors/promotion-forbidden.error.js';
import { PromotionNotFoundError } from '../../errors/promotion-not-found.error.js';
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
import { GetPromotionByIdQuery } from './get-promotion-by-id.query.js';

@QueryHandler(GetPromotionByIdQuery)
export class GetPromotionByIdHandler
  implements IQueryHandler<GetPromotionByIdQuery, PromotionReadModel>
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
  ) {}

  async execute(query: GetPromotionByIdQuery): Promise<PromotionReadModel> {
    const { actorUserId, organizationId, promotionId } = query.input;

    const promotion = await this.promotionRepository.findById(
      organizationId,
      promotionId,
    );
    if (!promotion) {
      throw new PromotionNotFoundError(promotionId);
    }

    const allowed = await this.authorizationPort.canReadResource({
      actorUserId,
      organizationId: promotion.organizationId,
      ownerBranchId: promotion.ownerBranchId,
      resource: 'PROMOTION',
    });
    if (!allowed) {
      throw new PromotionForbiddenError(
        'Actor is not authorized to view this promotion.',
      );
    }

    const parentCampaign = promotion.campaignId
      ? await this.campaignRepository.findById(
          promotion.organizationId,
          promotion.campaignId,
        )
      : null;

    return PromotionReadModelMapper.toPromotionReadModel(
      promotion,
      this.clock.now(),
      parentCampaign,
    );
  }
}
