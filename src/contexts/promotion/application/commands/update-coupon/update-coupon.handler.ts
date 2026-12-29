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
  PROMOTION_TRANSACTION_RUNNER,
  type PromotionTransactionRunner,
} from '../../ports/promotion-unit-of-work.port.js';
import type { CouponReadModel } from '../../read-models/coupon.read-model.js';
import { UpdateCouponCommand } from './update-coupon.command.js';

@CommandHandler(UpdateCouponCommand)
export class UpdateCouponHandler implements ICommandHandler<
  UpdateCouponCommand,
  CouponReadModel
> {
  constructor(
    @Inject(PROMOTION_AUTHORIZATION_PORT)
    private readonly authorizationPort: PromotionAuthorizationPort,
    @Inject(COUPON_REPOSITORY_PORT)
    private readonly couponRepository: CouponRepository,
    @Inject(PROMOTION_TRANSACTION_RUNNER)
    private readonly transactionRunner: PromotionTransactionRunner,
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

    const initialCoupon = await this.couponRepository.findById(
      organizationId,
      couponId,
    );
    if (!initialCoupon) {
      throw new CouponNotFoundError(couponId);
    }

    const allowed = await this.authorizationPort.canManageResource({
      actorUserId,
      organizationId: initialCoupon.organizationId,
      ownerBranchId: initialCoupon.ownerBranchId,
      resource: 'COUPON',
    });
    if (!allowed) {
      throw new PromotionForbiddenError(
        'Actor is not authorized to update this coupon.',
      );
    }

    const now = this.clock.now();
    await this.transactionRunner.run(async (tx) => {
      const lockedPromotion = await tx.findAndLockPromotion(
        initialCoupon.organizationId,
        initialCoupon.promotionId,
      );
      if (!lockedPromotion) {
        throw new PromotionNotFoundError(initialCoupon.promotionId);
      }

      await tx.findAndLockCoupon(initialCoupon.organizationId, couponId);
      const reconciledCoupon = await tx.reconcileCouponCountersFromLedger(
        initialCoupon.organizationId,
        couponId,
        now,
      );
      if (!reconciledCoupon) {
        throw new CouponNotFoundError(couponId);
      }

      reconciledCoupon.update({
        startsAt,
        endsAt,
        maxTotalUses,
        maxUsesPerCustomer,
        now,
      });

      reconciledCoupon.assertCompatibleWithPromotion(lockedPromotion);
      await tx.updateCoupon(reconciledCoupon);
    });

    const reloaded =
      (await this.couponRepository.findById(organizationId, couponId)) ??
      initialCoupon;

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
