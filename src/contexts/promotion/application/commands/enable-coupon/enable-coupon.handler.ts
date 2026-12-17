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
import { transitionCouponStatus } from '../coupon-lifecycle.helper.js';
import { EnableCouponCommand } from './enable-coupon.command.js';

@CommandHandler(EnableCouponCommand)
export class EnableCouponHandler
  implements ICommandHandler<EnableCouponCommand, CouponReadModel>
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

  async execute(command: EnableCouponCommand): Promise<CouponReadModel> {
    return transitionCouponStatus({
      ...command.input,
      action: 'enabled',
      transition: (coupon, now) => coupon.enable(now),
      requireNonArchivedPromotion: true,
      authorizationPort: this.authorizationPort,
      couponRepository: this.couponRepository,
      promotionRepository: this.promotionRepository,
      clock: this.clock,
      logger: this.logger,
    });
  }
}
