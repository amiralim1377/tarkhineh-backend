import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { PaginationProvider } from '../../../../../shared/application/pagination/pagination.provider.js';
import {
  CLOCK,
  type Clock,
} from '../../../../../shared/application/ports/clock.port.js';
import { CouponNotFoundError } from '../../errors/coupon-not-found.error.js';
import { PromotionForbiddenError } from '../../errors/promotion-forbidden.error.js';
import { PromotionReadModelMapper } from '../../mappers/promotion-read-model.mapper.js';
import {
  COUPON_USAGE_REPOSITORY_PORT,
  type CouponUsageRepository,
} from '../../ports/coupon-usage.repository.port.js';
import {
  COUPON_REPOSITORY_PORT,
  type CouponRepository,
} from '../../ports/coupon.repository.port.js';
import {
  PROMOTION_AUTHORIZATION_PORT,
  type PromotionAuthorizationPort,
} from '../../ports/promotion-authorization.port.js';
import {
  GetCouponUsageQuery,
  type GetCouponUsageQueryResult,
} from './get-coupon-usage.query.js';

@QueryHandler(GetCouponUsageQuery)
export class GetCouponUsageHandler
  implements IQueryHandler<GetCouponUsageQuery, GetCouponUsageQueryResult>
{
  constructor(
    @Inject(PROMOTION_AUTHORIZATION_PORT)
    private readonly authorizationPort: PromotionAuthorizationPort,
    @Inject(COUPON_REPOSITORY_PORT)
    private readonly couponRepository: CouponRepository,
    @Inject(COUPON_USAGE_REPOSITORY_PORT)
    private readonly couponUsageRepository: CouponUsageRepository,
    private readonly paginationProvider: PaginationProvider,
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  async execute(
    query: GetCouponUsageQuery,
  ): Promise<GetCouponUsageQueryResult> {
    const { actorUserId, organizationId, couponId, status, page, pageSize } =
      query.input;

    const initialCoupon = await this.couponRepository.findById(
      organizationId,
      couponId,
    );
    if (!initialCoupon) {
      throw new CouponNotFoundError(couponId);
    }

    const allowed = await this.authorizationPort.canReadResource({
      actorUserId,
      organizationId: initialCoupon.organizationId,
      ownerBranchId: initialCoupon.ownerBranchId,
      resource: 'COUPON',
    });
    if (!allowed) {
      throw new PromotionForbiddenError(
        'Actor is not authorized to view usage for this coupon.',
      );
    }

    const now = this.clock.now();
    const coupon = initialCoupon;

    const pagination = this.paginationProvider.resolveOffsetPagination({
      page,
      pageSize,
    });

    const [metrics, activeTotalCounts, recordsPage] = await Promise.all([
      this.couponUsageRepository.findSummaryByCouponId(
        coupon.organizationId,
        coupon.id,
      ),
      this.couponUsageRepository.countActiveTotalUsageForCoupons({
        organizationId: coupon.organizationId,
        couponIds: [coupon.id],
        now,
      }),
      this.couponUsageRepository.findRecordsPageByCouponId({
        organizationId: coupon.organizationId,
        couponId: coupon.id,
        status,
        offset: pagination.offset,
        limit: pagination.pageSize,
      }),
    ]);

    const couponReadModel = PromotionReadModelMapper.toCouponReadModel(
      coupon,
      now,
    );
    const activeTotalUses = activeTotalCounts.get(coupon.id) ?? 0;
    const remainingTotalUses =
      coupon.maxTotalUses === null
        ? null
        : Math.max(0, coupon.maxTotalUses - activeTotalUses);

    return {
      coupon: couponReadModel,
      summary: {
        couponId: coupon.id,
        promotionId: coupon.promotionId,
        code: coupon.code.value,
        maxTotalUses: coupon.maxTotalUses,
        maxUsesPerCustomer: coupon.maxUsesPerCustomer,
        reservedCount: metrics.reservedCount,
        redeemedCount: metrics.redeemedCount,
        releasedCount: metrics.releasedCount,
        expiredCount: metrics.expiredCount,
        remainingTotalUses,
        totalDiscountGrantedInToman: metrics.totalDiscountGrantedInToman,
      },
      usages: this.paginationProvider.createPaginatedResult({
        items: recordsPage.items.map((record) =>
          PromotionReadModelMapper.toCouponUsageRecordReadModel(record),
        ),
        totalItems: recordsPage.totalItems,
        pagination,
      }),
    };
  }
}
