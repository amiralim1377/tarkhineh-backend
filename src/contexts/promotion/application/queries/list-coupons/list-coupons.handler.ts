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
  COUPON_REPOSITORY_PORT,
  type CouponRepository,
} from '../../ports/coupon.repository.port.js';
import {
  PROMOTION_AUTHORIZATION_PORT,
  type PromotionAuthorizationPort,
} from '../../ports/promotion-authorization.port.js';
import type { CouponReadModel } from '../../read-models/coupon.read-model.js';
import { ListCouponsQuery } from './list-coupons.query.js';

@QueryHandler(ListCouponsQuery)
export class ListCouponsHandler
  implements IQueryHandler<ListCouponsQuery, PaginatedResult<CouponReadModel>>
{
  constructor(
    @Inject(PROMOTION_AUTHORIZATION_PORT)
    private readonly authorizationPort: PromotionAuthorizationPort,
    @Inject(COUPON_REPOSITORY_PORT)
    private readonly couponRepository: CouponRepository,
    private readonly paginationProvider: PaginationProvider,
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  async execute(
    query: ListCouponsQuery,
  ): Promise<PaginatedResult<CouponReadModel>> {
    const {
      actorUserId,
      organizationId,
      promotionId,
      ownerType,
      ownerBranchId,
      branchId,
      status,
      search,
      page,
      pageSize,
    } = query.input;

    const allowed = await this.authorizationPort.canReadResource({
      actorUserId,
      organizationId,
      ownerBranchId: ownerBranchId ?? null,
      resource: 'COUPON',
    });
    if (!allowed) {
      throw new PromotionForbiddenError(
        'Actor is not authorized to view coupons in this scope.',
      );
    }

    const pagination = this.paginationProvider.resolveOffsetPagination({
      page,
      pageSize,
    });

    const result = await this.couponRepository.findPage({
      organizationId,
      promotionId,
      ownerType,
      ownerBranchId,
      branchId,
      status,
      search: search?.trim() || undefined,
      offset: pagination.offset,
      limit: pagination.pageSize,
    });

    const now = this.clock.now();
    return this.paginationProvider.createPaginatedResult({
      items: result.items.map((coupon) =>
        PromotionReadModelMapper.toCouponReadModel(coupon, now),
      ),
      totalItems: result.totalItems,
      pagination,
    });
  }
}
