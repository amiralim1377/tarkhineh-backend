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
import { Campaign } from '../../../domain/entities/campaign.js';
import { Promotion } from '../../../domain/entities/promotion.js';
import { CampaignPromotionCompatibilityPolicy } from '../../../domain/policies/campaign-promotion-compatibility.policy.js';
import { CampaignNotFoundError } from '../../errors/campaign-not-found.error.js';
import { PromotionForbiddenError } from '../../errors/promotion-forbidden.error.js';
import { PromotionReadModelMapper } from '../../mappers/promotion-read-model.mapper.js';
import {
  CAMPAIGN_REPOSITORY_PORT,
  type CampaignRepository,
} from '../../ports/campaign.repository.port.js';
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
import { CreatePromotionCommand } from './create-promotion.command.js';

@CommandHandler(CreatePromotionCommand)
export class CreatePromotionHandler implements ICommandHandler<
  CreatePromotionCommand,
  PromotionReadModel
> {
  constructor(
    @Inject(PROMOTION_AUTHORIZATION_PORT)
    private readonly authorizationPort: PromotionAuthorizationPort,
    @Inject(PROMOTION_REPOSITORY_PORT)
    private readonly promotionRepository: PromotionRepository,
    @Inject(CAMPAIGN_REPOSITORY_PORT)
    private readonly campaignRepository: CampaignRepository,
    @Inject(PROMOTION_UNIT_OF_WORK)
    private readonly unitOfWork: PromotionUnitOfWork,
    private readonly scopeValidator: PromotionScopeAndTargetValidatorService,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: CreatePromotionCommand): Promise<PromotionReadModel> {
    const {
      actorUserId,
      organizationId,
      ownerType,
      ownerBranchId = null,
      campaignId: rawCampaignId = null,
      name,
      description,
      scopeType,
      selectedBranchIds,
      startsAt,
      endsAt,
      status,
      activationMode,
      targetType,
      targetReferences,
      effectType,
      percentageBps,
      fixedAmountInToman,
      applicationBasis,
      maxDiscountAmountInToman,
      minOrderSubtotalInToman,
      minEligibleQuantity,
      allowedFulfillmentTypes,
      priority,
      stackingMode,
      exclusivityGroup,
      maxTotalApplications,
      maxApplicationsPerCustomer,
    } = command.input;

    const canManagePromotion = await this.authorizationPort.canManageResource({
      actorUserId,
      organizationId,
      ownerBranchId,
      resource: 'PROMOTION',
    });
    if (!canManagePromotion) {
      throw new PromotionForbiddenError(
        'Actor is not authorized to create promotions in this scope.',
      );
    }

    const normalizedCampaignId = rawCampaignId?.trim() || null;
    let parentCampaign: Campaign | null = null;
    if (normalizedCampaignId !== null) {
      parentCampaign = await this.campaignRepository.findById(
        organizationId,
        normalizedCampaignId,
      );
      if (!parentCampaign) {
        throw new CampaignNotFoundError(normalizedCampaignId);
      }

      const canManageCampaign = await this.authorizationPort.canManageResource({
        actorUserId,
        organizationId: parentCampaign.organizationId,
        ownerBranchId: parentCampaign.ownerBranchId,
        resource: 'CAMPAIGN',
      });
      if (!canManageCampaign) {
        throw new PromotionForbiddenError(
          'Actor is not authorized to attach promotions to this campaign.',
        );
      }
    }

    const now = this.clock.now();
    const promotion = Promotion.create({
      organizationId,
      ownerType,
      ownerBranchId,
      campaignId: normalizedCampaignId,
      name,
      description,
      scopeType,
      selectedBranchIds,
      startsAt,
      endsAt,
      status,
      activationMode,
      targetType,
      targetReferences,
      effectType,
      percentageBps,
      fixedAmountInToman,
      applicationBasis,
      maxDiscountAmountInToman,
      minOrderSubtotalInToman,
      minEligibleQuantity,
      allowedFulfillmentTypes,
      priority,
      stackingMode,
      exclusivityGroup,
      maxTotalApplications,
      maxApplicationsPerCustomer,
      createdByUserId: actorUserId,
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

    if (normalizedCampaignId !== null) {
      parentCampaign = await this.unitOfWork.execute(
        async ({
          campaignRepository: campaignTransaction,
          promotionRepository: promotionTransaction,
        }) => {
          const lockedCampaign = await campaignTransaction.findAndLockCampaign(
            organizationId,
            normalizedCampaignId,
          );

          if (!lockedCampaign) {
            throw new CampaignNotFoundError(normalizedCampaignId);
          }

          CampaignPromotionCompatibilityPolicy.assertCompatible(
            lockedCampaign,
            promotion,
          );

          await promotionTransaction.savePromotion(promotion);

          return lockedCampaign;
        },
      );
    } else {
      await this.promotionRepository.save(promotion);
    }

    this.logger.info('Promotion created', {
      event: 'promotion.promotion.created',
      context: 'promotion',
      promotionId: promotion.id,
      organizationId: promotion.organizationId,
      ownerType: promotion.ownerType,
      ownerBranchId: promotion.ownerBranchId,
      campaignId: promotion.campaignId,
      activationMode: promotion.activationMode,
      targetType: promotion.target.targetType,
      effectType: promotion.effect.effectType,
      actorUserId,
    });

    return PromotionReadModelMapper.toPromotionReadModel(
      promotion,
      now,
      parentCampaign,
    );
  }
}
