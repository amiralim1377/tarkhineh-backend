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
import { CouponNotFoundError } from '../../errors/coupon-not-found.error.js';
import { PromotionForbiddenError } from '../../errors/promotion-forbidden.error.js';
import { PromotionNotFoundError } from '../../errors/promotion-not-found.error.js';
import { PromotionReadModelMapper } from '../../mappers/promotion-read-model.mapper.js';
import {
  COUPON_REPOSITORY_PORT,
  type CouponRepository,
} from '../../ports/coupon.repository.port.js';
import {
  PROMOTION_AUTHORIZATION_PORT,
  type PromotionAuthorizationPort,
} from '../../ports/promotion-authorization.port.js';
import {
  PROMOTION_REPOSITORY_PORT,
  type PromotionRepository,
} from '../../ports/promotion.repository.port.js';
import type { CouponReadModel } from '../../read-models/coupon.read-model.js';
import { UpdateCouponCommand } from './update-coupon.command.js';

@CommandHandler(UpdateCouponCommand)
export class UpdateCouponHandler
  implements ICommandHandler<UpdateCouponCommand, CouponReadModel>
{
  constructor(
    @Inject(PROMOTION_AUTHORIZATION_PORT)
    private readonly authorizationPort: PromotionAuthorizationPort,
    @Inject(COUPON_REPOSITORY_PORT)
    private readonly couponRepository: CouponRepository,
    @Inject(PROMOTION_REPOSITORY_PORT)
    private readonly promotionRepository: PromotionRepository,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: UpdateCouponCommand): Promise<CouponReadModel> {
    const {
      actorUserId,
      organizationId,
      couponId,
      startsAt,
      endsAt,
      maxTotalUses,
      maxUsesPerCustomer,
    } = command.input;

    const coupon = await this.couponRepository.findById(
      organizationId,
      couponId,
    );
    if (!coupon) {
      throw new CouponNotFoundError(couponId);
    }

    const allowed = await this.authorizationPort.canManageResource({
      actorUserId,
      organizationId: coupon.organizationId,
      ownerBranchId: coupon.ownerBranchId,
      resource: 'COUPON',
    });
    if (!allowed) {
      throw new PromotionForbiddenError(
        'Actor is not authorized to update this coupon.',
      );
    }

    const promotion = await this.promotionRepository.findById(
      coupon.organizationId,
      coupon.promotionId,
    );
    if (!promotion) {
      throw new PromotionNotFoundError(coupon.promotionId);
    }

    const now = this.clock.now();
    coupon.update({
      startsAt,
      endsAt,
      maxTotalUses,
      maxUsesPerCustomer,
      now,
    });

    coupon.assertCompatibleWithPromotion(promotion);

    await this.couponRepository.update(coupon);

    const reloaded =
      (await this.couponRepository.findById(
        coupon.organizationId,
        coupon.id,
      )) ?? coupon;

    this.logger.info('Coupon updated', {
      event: 'promotion.coupon.updated',
      context: 'promotion',
      couponId: reloaded.id,
      promotionId: reloaded.promotionId,
      organizationId: reloaded.organizationId,
      version: reloaded.version,
      actorUserId,
    });

    return PromotionReadModelMapper.toCouponReadModel(reloaded, now);
  }
}
