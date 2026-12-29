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
import { Coupon } from '../../../domain/entities/coupon.js';
import { PromotionForbiddenError } from '../../errors/promotion-forbidden.error.js';
import { PromotionNotFoundError } from '../../errors/promotion-not-found.error.js';
import { PromotionReadModelMapper } from '../../mappers/promotion-read-model.mapper.js';
import {
  PROMOTION_AUTHORIZATION_PORT,
  type PromotionAuthorizationPort,
} from '../../ports/promotion-authorization.port.js';
import {
  PROMOTION_REPOSITORY_PORT,
  type PromotionRepository,
} from '../../ports/promotion.repository.port.js';
import {
  PROMOTION_UNIT_OF_WORK,
  type PromotionUnitOfWork,
} from '../../ports/promotion-unit-of-work.port.js';
import type { CouponReadModel } from '../../read-models/coupon.read-model.js';
import { PromotionScopeAndTargetValidatorService } from '../../services/promotion-scope-and-target-validator.service.js';
import { CreateCouponCommand } from './create-coupon.command.js';

@CommandHandler(CreateCouponCommand)
export class CreateCouponHandler implements ICommandHandler<
  CreateCouponCommand,
  CouponReadModel
> {
  constructor(
    @Inject(PROMOTION_AUTHORIZATION_PORT)
    private readonly authorizationPort: PromotionAuthorizationPort,
    @Inject(PROMOTION_REPOSITORY_PORT)
    private readonly promotionRepository: PromotionRepository,
    @Inject(PROMOTION_UNIT_OF_WORK)
    private readonly unitOfWork: PromotionUnitOfWork,
    private readonly scopeValidator: PromotionScopeAndTargetValidatorService,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: CreateCouponCommand): Promise<CouponReadModel> {
    const {
      actorUserId,
      organizationId,
      promotionId,
      ownerType,
      ownerBranchId = null,
      branchId = null,
      code,
      status,
      startsAt,
      endsAt,
      maxTotalUses,
      maxUsesPerCustomer,
    } = command.input;

    const canManageCoupon = await this.authorizationPort.canManageResource({
      actorUserId,
      organizationId,
      ownerBranchId,
      resource: 'COUPON',
    });

    if (!canManageCoupon) {
      throw new PromotionForbiddenError(
        'Actor is not authorized to create coupons in this scope.',
      );
    }

    const initialPromotion = await this.promotionRepository.findById(
      organizationId,
      promotionId,
    );

    if (!initialPromotion) {
      throw new PromotionNotFoundError(promotionId);
    }

    const canManagePromotion = await this.authorizationPort.canManageResource({
      actorUserId,
      organizationId: initialPromotion.organizationId,
      ownerBranchId: initialPromotion.ownerBranchId,
      resource: 'PROMOTION',
    });

    if (!canManagePromotion) {
      throw new PromotionForbiddenError(
        'Actor is not authorized to issue coupons for this promotion.',
      );
    }

    const now = this.clock.now();

    const coupon = Coupon.create({
      organizationId: initialPromotion.organizationId,
      promotionId: initialPromotion.id,
      ownerType,
      ownerBranchId,
      branchId,
      code,
      status,
      startsAt,
      endsAt,
      maxTotalUses,
      maxUsesPerCustomer,
      createdByUserId: actorUserId,
      now,
    });

    if (coupon.branchId !== null) {
      await this.scopeValidator.validateBranchBelongsToOrganization(
        coupon.organizationId,
        coupon.branchId,
      );
    }

    await this.unitOfWork.execute(
      async ({
        promotionRepository: promotionTransaction,
        couponRepository: couponTransaction,
      }) => {
        const lockedPromotion = await promotionTransaction.findAndLockPromotion(
          organizationId,
          promotionId,
        );

        if (!lockedPromotion) {
          throw new PromotionNotFoundError(promotionId);
        }

        coupon.assertCompatibleWithPromotion(lockedPromotion);

        await couponTransaction.saveCoupon(coupon);
      },
    );

    this.logger.info('Coupon created', {
      event: 'promotion.coupon.created',
      context: 'promotion',
      couponId: coupon.id,
      promotionId: coupon.promotionId,
      organizationId: coupon.organizationId,
      ownerType: coupon.ownerType,
      ownerBranchId: coupon.ownerBranchId,
      branchId: coupon.branchId,
      code: coupon.code.value,
      actorUserId,
    });

    return PromotionReadModelMapper.toCouponReadModel(coupon, now);
  }
}
