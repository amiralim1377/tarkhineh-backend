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
import { CampaignPromotionIncompatibilityError } from '../../../domain/errors/campaign-promotion-incompatibility.error.js';
import { PROMOTION_ERROR_CODE } from '../../../domain/errors/promotion-error-code.js';
import { CampaignNotFoundError } from '../../errors/campaign-not-found.error.js';
import { PromotionForbiddenError } from '../../errors/promotion-forbidden.error.js';
import { PromotionNotFoundError } from '../../errors/promotion-not-found.error.js';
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
import {
  DetachPromotionFromCampaignCommand,
  type DetachPromotionFromCampaignResult,
} from './detach-promotion-from-campaign.command.js';

@CommandHandler(DetachPromotionFromCampaignCommand)
export class DetachPromotionFromCampaignHandler implements ICommandHandler<
  DetachPromotionFromCampaignCommand,
  DetachPromotionFromCampaignResult
> {
  constructor(
    @Inject(PROMOTION_AUTHORIZATION_PORT)
    private readonly authorizationPort: PromotionAuthorizationPort,
    @Inject(CAMPAIGN_REPOSITORY_PORT)
    private readonly campaignRepository: CampaignRepository,
    @Inject(PROMOTION_REPOSITORY_PORT)
    private readonly promotionRepository: PromotionRepository,
    @Inject(PROMOTION_UNIT_OF_WORK)
    private readonly unitOfWork: PromotionUnitOfWork,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(
    command: DetachPromotionFromCampaignCommand,
  ): Promise<DetachPromotionFromCampaignResult> {
    const { actorUserId, organizationId, campaignId, promotionId } =
      command.input;

    const initialCampaign = await this.campaignRepository.findById(
      organizationId,
      campaignId,
    );
    if (!initialCampaign) {
      throw new CampaignNotFoundError(campaignId);
    }

    const canManageCampaign = await this.authorizationPort.canManageResource({
      actorUserId,
      organizationId: initialCampaign.organizationId,
      ownerBranchId: initialCampaign.ownerBranchId,
      resource: 'CAMPAIGN',
    });
    if (!canManageCampaign) {
      throw new PromotionForbiddenError(
        'Actor is not authorized to manage this campaign.',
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
        'Actor is not authorized to manage this promotion.',
      );
    }

    const now = this.clock.now();

    const { campaign, promotion } = await this.unitOfWork.execute(
      async ({
        campaignRepository: campaignTransaction,
        promotionRepository: promotionTransaction,
      }) => {
        const lockedCampaign = await campaignTransaction.findAndLockCampaign(
          organizationId,
          campaignId,
        );

        if (!lockedCampaign) {
          throw new CampaignNotFoundError(campaignId);
        }

        const lockedPromotion = await promotionTransaction.findAndLockPromotion(
          organizationId,
          promotionId,
        );

        if (!lockedPromotion) {
          throw new PromotionNotFoundError(promotionId);
        }

        if (lockedPromotion.campaignId !== lockedCampaign.id) {
          throw new CampaignPromotionIncompatibilityError(
            PROMOTION_ERROR_CODE.CAMPAIGN_COMPATIBILITY_NOT_ATTACHED,
            `Promotion "${lockedPromotion.id}" is not attached to campaign "${lockedCampaign.id}".`,
          );
        }

        lockedPromotion.detachFromCampaign(now);

        await promotionTransaction.updatePromotion(lockedPromotion);

        return {
          campaign: lockedCampaign,
          promotion: lockedPromotion,
        };
      },
    );

    const updatedPromotion =
      (await this.promotionRepository.findById(
        promotion.organizationId,
        promotion.id,
      )) ?? promotion;

    this.logger.info('Promotion detached from campaign', {
      event: 'promotion.campaign.promotion_detached',
      context: 'promotion',
      campaignId: campaign.id,
      promotionId: updatedPromotion.id,
      organizationId: campaign.organizationId,
      actorUserId,
    });

    return {
      campaign: PromotionReadModelMapper.toCampaignReadModel(campaign, now),
      promotion: PromotionReadModelMapper.toPromotionReadModel(
        updatedPromotion,
        now,
        null,
      ),
    };
  }
}
