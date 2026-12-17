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
import type { CampaignReadModel } from '../../read-models/campaign.read-model.js';
import { ListCampaignsQuery } from './list-campaigns.query.js';

@QueryHandler(ListCampaignsQuery)
export class ListCampaignsHandler
  implements
    IQueryHandler<ListCampaignsQuery, PaginatedResult<CampaignReadModel>>
{
  constructor(
    @Inject(PROMOTION_AUTHORIZATION_PORT)
    private readonly authorizationPort: PromotionAuthorizationPort,
    @Inject(CAMPAIGN_REPOSITORY_PORT)
    private readonly campaignRepository: CampaignRepository,
    private readonly paginationProvider: PaginationProvider,
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  async execute(
    query: ListCampaignsQuery,
  ): Promise<PaginatedResult<CampaignReadModel>> {
    const {
      actorUserId,
      organizationId,
      ownerType,
      ownerBranchId,
      status,
      search,
      page,
      pageSize,
    } = query.input;

    const allowed = await this.authorizationPort.canReadResource({
      actorUserId,
      organizationId,
      ownerBranchId: ownerBranchId ?? null,
      resource: 'CAMPAIGN',
    });
    if (!allowed) {
      throw new PromotionForbiddenError(
        'Actor is not authorized to view campaigns in this scope.',
      );
    }

    const pagination = this.paginationProvider.resolveOffsetPagination({
      page,
      pageSize,
    });

    const result = await this.campaignRepository.findPage({
      organizationId,
      ownerType,
      ownerBranchId,
      status,
      search: search?.trim() || undefined,
      offset: pagination.offset,
      limit: pagination.pageSize,
    });

    const now = this.clock.now();
    return this.paginationProvider.createPaginatedResult({
      items: result.items.map((campaign) =>
        PromotionReadModelMapper.toCampaignReadModel(campaign, now),
      ),
      totalItems: result.totalItems,
      pagination,
    });
  }
}
