import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { PaginatedResult } from '../../../../../shared/application/pagination/contracts/pagination.contract.js';
import { PaginationProvider } from '../../../../../shared/application/pagination/pagination.provider.js';
import {
  CLOCK,
  type Clock,
} from '../../../../../shared/application/ports/clock.port.js';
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
import { ListPromotionsQuery } from './list-promotions.query.js';

@QueryHandler(ListPromotionsQuery)
export class ListPromotionsHandler
  implements
    IQueryHandler<ListPromotionsQuery, PaginatedResult<PromotionReadModel>>
{
  constructor(
    @Inject(PROMOTION_AUTHORIZATION_PORT)
    private readonly authorizationPort: PromotionAuthorizationPort,
    @Inject(PROMOTION_REPOSITORY_PORT)
    private readonly promotionRepository: PromotionRepository,
    @Inject(CAMPAIGN_REPOSITORY_PORT)
    private readonly campaignRepository: CampaignRepository,
    private readonly paginationProvider: PaginationProvider,
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  async execute(
    query: ListPromotionsQuery,
  ): Promise<PaginatedResult<PromotionReadModel>> {
    const {
      actorUserId,
      organizationId,
      ownerType,
      ownerBranchId,
      campaignId,
      status,
      activationMode,
      targetType,
      search,
      page,
      pageSize,
    } = query.input;

    const allowed = await this.authorizationPort.canReadResource({
      actorUserId,
      organizationId,
      ownerBranchId: ownerBranchId ?? null,
      resource: 'PROMOTION',
    });
    if (!allowed) {
      throw new PromotionForbiddenError(
        'Actor is not authorized to view promotions in this scope.',
      );
    }

    const pagination = this.paginationProvider.resolveOffsetPagination({
      page,
      pageSize,
    });

    const result = await this.promotionRepository.findPage({
      organizationId,
      ownerType,
      ownerBranchId,
      campaignId,
      status,
      activationMode,
      targetType,
      search: search?.trim() || undefined,
      offset: pagination.offset,
      limit: pagination.pageSize,
    });

    const campaignIds = [
      ...new Set(
        result.items
          .map((promotion) => promotion.campaignId)
          .filter((id): id is string => id !== null),
      ),
    ];

    const campaignsById =
      campaignIds.length > 0
        ? await this.campaignRepository.findByIds(organizationId, campaignIds)
        : new Map();

    const now = this.clock.now();
    return this.paginationProvider.createPaginatedResult({
      items: result.items.map((promotion) =>
        PromotionReadModelMapper.toPromotionReadModel(
          promotion,
          now,
          promotion.campaignId
            ? (campaignsById.get(promotion.campaignId) ?? null)
            : null,
        ),
      ),
      totalItems: result.totalItems,
      pagination,
    });
  }
}
