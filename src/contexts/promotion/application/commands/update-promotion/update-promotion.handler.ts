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
import type { Campaign } from '../../../domain/entities/campaign.entity.js';
import { CampaignPromotionCompatibilityPolicy } from '../../../domain/policies/campaign-promotion-compatibility.policy.js';
import { PromotionForbiddenError } from '../../errors/promotion-forbidden.error.js';
import { PromotionHasCouponsError } from '../../errors/promotion-has-coupons.error.js';
import { PromotionNotFoundError } from '../../errors/promotion-not-found.error.js';
import { PromotionReadModelMapper } from '../../mappers/promotion-read-model.mapper.js';
import {
  CAMPAIGN_REPOSITORY_PORT,
  type CampaignRepository,
} from '../../ports/campaign.repository.port.js';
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
import type { PromotionReadModel } from '../../read-models/promotion.read-model.js';
import { PromotionScopeAndTargetValidatorService } from '../../services/promotion-scope-and-target-validator.service.js';
import { UpdatePromotionCommand } from './update-promotion.command.js';

@CommandHandler(UpdatePromotionCommand)
export class UpdatePromotionHandler
  implements ICommandHandler<UpdatePromotionCommand, PromotionReadModel>
{
  constructor(
    @Inject(PROMOTION_AUTHORIZATION_PORT)
    private readonly authorizationPort: PromotionAuthorizationPort,
    @Inject(PROMOTION_REPOSITORY_PORT)
    private readonly promotionRepository: PromotionRepository,
    @Inject(CAMPAIGN_REPOSITORY_PORT)
    private readonly campaignRepository: CampaignRepository,
    @Inject(COUPON_REPOSITORY_PORT)
    private readonly couponRepository: CouponRepository,
    private readonly scopeValidator: PromotionScopeAndTargetValidatorService,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: UpdatePromotionCommand): Promise<PromotionReadModel> {
    const {
      actorUserId,
      organizationId,
      promotionId,
      ...updates
    } = command.input;

    const promotion = await this.promotionRepository.findById(
      organizationId,
      promotionId,
    );
    if (!promotion) {
      throw new PromotionNotFoundError(promotionId);
    }

    const allowed = await this.authorizationPort.canManageResource({
      actorUserId,
      organizationId: promotion.organizationId,
      ownerBranchId: promotion.ownerBranchId,
      resource: 'PROMOTION',
    });
    if (!allowed) {
      throw new PromotionForbiddenError(
        'Actor is not authorized to update this promotion.',
      );
    }

    const now = this.clock.now();
    promotion.update({
      ...updates,
      now,
    });

    await this.scopeValidator.validateOrganizationAndBranches({
      organizationId: promotion.organizationId,
      ownerType: promotion.ownerType,
      ownerBranchId: promotion.ownerBranchId,
      scopeType: promotion.scope.scopeType,
      selectedBranchIds: promotion.scope.selectedBranchIds,
    });

    await this.scopeValidator.validateDiscountTargetReferences({
      organizationId: promotion.organizationId,
      scope: promotion.scope,
      target: promotion.target,
    });

    const coupons = await this.couponRepository.findByPromotionId(
      promotion.organizationId,
      promotion.id,
    );
    const nonArchivedCoupons = coupons.filter((coupon) => !coupon.isArchived());

    if (!promotion.supportsCoupon() && nonArchivedCoupons.length > 0) {
      throw new PromotionHasCouponsError(promotion.id);
    }

    for (const coupon of nonArchivedCoupons) {
      coupon.assertCompatibleWithPromotion(promotion);
    }

    let parentCampaign: Campaign | null = null;
    if (promotion.campaignId !== null) {
      parentCampaign = await this.campaignRepository.findById(
        promotion.organizationId,
        promotion.campaignId,
      );
      if (parentCampaign) {
        CampaignPromotionCompatibilityPolicy.assertCompatible(
          parentCampaign,
          promotion,
        );
      }
    }

    await this.promotionRepository.update(promotion);

    const reloaded =
      (await this.promotionRepository.findById(
        promotion.organizationId,
        promotion.id,
      )) ?? promotion;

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
