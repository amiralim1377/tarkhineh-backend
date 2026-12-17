import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import {
  CLOCK,
  type Clock,
} from '../../../../../shared/application/ports/clock.port.js';
import { CouponNotFoundError } from '../../errors/coupon-not-found.error.js';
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
import { GetCouponByIdQuery } from './get-coupon-by-id.query.js';

@QueryHandler(GetCouponByIdQuery)
export class GetCouponByIdHandler
  implements IQueryHandler<GetCouponByIdQuery, CouponReadModel>
{
  constructor(
    @Inject(PROMOTION_AUTHORIZATION_PORT)
    private readonly authorizationPort: PromotionAuthorizationPort,
    @Inject(COUPON_REPOSITORY_PORT)
    private readonly couponRepository: CouponRepository,
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  async execute(query: GetCouponByIdQuery): Promise<CouponReadModel> {
    const { actorUserId, organizationId, couponId } = query.input;

    const coupon = await this.couponRepository.findById(
      organizationId,
      couponId,
    );
    if (!coupon) {
      throw new CouponNotFoundError(couponId);
    }

    const allowed = await this.authorizationPort.canReadResource({
      actorUserId,
      organizationId: coupon.organizationId,
      ownerBranchId: coupon.ownerBranchId,
      resource: 'COUPON',
    });
    if (!allowed) {
      throw new PromotionForbiddenError(
        'Actor is not authorized to view this coupon.',
      );
    }

    return PromotionReadModelMapper.toCouponReadModel(coupon, this.clock.now());
  }
}
