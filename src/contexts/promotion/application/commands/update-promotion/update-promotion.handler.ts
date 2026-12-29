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
import type { Campaign } from '../../../domain/entities/campaign.js';
import { CampaignPromotionCompatibilityPolicy } from '../../../domain/policies/campaign-promotion-compatibility.policy.js';
import { CampaignNotFoundError } from '../../errors/campaign-not-found.error.js';
import { PromotionConcurrencyConflictError } from '../../errors/promotion-concurrency-conflict.error.js';
import { PromotionForbiddenError } from '../../errors/promotion-forbidden.error.js';
import { PromotionHasCouponsError } from '../../errors/promotion-has-coupons.error.js';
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
import type { PromotionReadModel } from '../../read-models/promotion.read-model.js';
import { PromotionScopeAndTargetValidatorService } from '../../services/promotion-scope-and-target-validator.service.js';
import { UpdatePromotionCommand } from './update-promotion.command.js';

@CommandHandler(UpdatePromotionCommand)
export class UpdatePromotionHandler implements ICommandHandler<
  UpdatePromotionCommand,
  PromotionReadModel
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

  async execute(command: UpdatePromotionCommand): Promise<PromotionReadModel> {
    const { actorUserId, organizationId, promotionId, ...updates } =
      command.input;

    const initialPromotion = await this.promotionRepository.findById(
      organizationId,
      promotionId,
    );
    if (!initialPromotion) {
      throw new PromotionNotFoundError(promotionId);
    }

    const allowed = await this.authorizationPort.canManageResource({
      actorUserId,
      organizationId: initialPromotion.organizationId,
      ownerBranchId: initialPromotion.ownerBranchId,
      resource: 'PROMOTION',
    });
    if (!allowed) {
      throw new PromotionForbiddenError(
        'Actor is not authorized to update this promotion.',
      );
    }

    const now = this.clock.now();
    initialPromotion.update({
      ...updates,
      now,
    });

    await this.scopeValidator.validateOrganizationAndBranches({
      organizationId: initialPromotion.organizationId,
      ownerType: initialPromotion.ownerType,
      ownerBranchId: initialPromotion.ownerBranchId,
      scopeType: initialPromotion.scope.scopeType,
      selectedBranchIds: initialPromotion.scope.selectedBranchIds,
    });

    await this.scopeValidator.validateDiscountTargetReferences({
      organizationId: initialPromotion.organizationId,
      scope: initialPromotion.scope,
      target: initialPromotion.target,
    });

    const { parentCampaign } = await this.unitOfWork.execute(
      async ({
        campaignRepository: campaignTransaction,
        promotionRepository: promotionTransaction,
        couponRepository: couponTransaction,
      }) => {
        let lockedCampaign: Campaign | null = null;

        if (initialPromotion.campaignId !== null) {
          lockedCampaign = await campaignTransaction.findAndLockCampaign(
            organizationId,
            initialPromotion.campaignId,
          );

          if (!lockedCampaign) {
            throw new CampaignNotFoundError(initialPromotion.campaignId);
          }
        }

        const lockedPromotion = await promotionTransaction.findAndLockPromotion(
          organizationId,
          promotionId,
        );

        if (!lockedPromotion) {
          throw new PromotionNotFoundError(promotionId);
        }

        const reconciledPromotion =
          await promotionTransaction.reconcilePromotionCountersFromLedger(
            organizationId,
            promotionId,
            now,
          );

        if (!reconciledPromotion) {
          throw new PromotionNotFoundError(promotionId);
        }

        if (
          reconciledPromotion.campaignId !==
          (initialPromotion.campaignId ?? null)
        ) {
          throw new PromotionConcurrencyConflictError(
            'Promotion',
            reconciledPromotion.id,
          );
        }

        const coupons = await couponTransaction.findAndLockCouponsByPromotionId(
          reconciledPromotion.organizationId,
          reconciledPromotion.id,
        );

        reconciledPromotion.update({
          ...updates,
          now,
        });

        const nonArchivedCoupons = coupons.filter(
          (coupon) => !coupon.isArchived(),
        );

        if (
          !reconciledPromotion.supportsCoupon() &&
          nonArchivedCoupons.length > 0
        ) {
          throw new PromotionHasCouponsError(reconciledPromotion.id);
        }

        for (const coupon of nonArchivedCoupons) {
          coupon.assertCompatibleWithPromotion(reconciledPromotion);
        }

        if (lockedCampaign) {
          CampaignPromotionCompatibilityPolicy.assertCompatible(
            lockedCampaign,
            reconciledPromotion,
          );
        }

        await promotionTransaction.updatePromotion(reconciledPromotion);

        return { parentCampaign: lockedCampaign };
      },
    );

    const reloaded =
      (await this.promotionRepository.findById(organizationId, promotionId)) ??
      initialPromotion;

    this.logger.info('Promotion updated', {
      event: 'promotion.promotion.updated',
      context: 'promotion',
      promotionId: reloaded.id,
      organizationId: reloaded.organizationId,
      version: reloaded.version,
      actorUserId,
    });

    return PromotionReadModelMapper.toPromotionReadModel(
      reloaded,
      now,
      parentCampaign,
    );
  }
}
