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
import { ArchiveCouponCommand } from './archive-coupon.command.js';

@CommandHandler(ArchiveCouponCommand)
export class ArchiveCouponHandler
  implements ICommandHandler<ArchiveCouponCommand, CouponReadModel>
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

  async execute(command: ArchiveCouponCommand): Promise<CouponReadModel> {
    return transitionCouponStatus({
      ...command.input,
      action: 'archived',
      transition: (coupon, now) => coupon.archive(now),
      authorizationPort: this.authorizationPort,
      couponRepository: this.couponRepository,
      promotionRepository: this.promotionRepository,
      clock: this.clock,
      logger: this.logger,
    });
  }
}
