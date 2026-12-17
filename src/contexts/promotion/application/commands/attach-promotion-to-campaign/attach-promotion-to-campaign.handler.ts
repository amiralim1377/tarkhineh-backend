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
import { CampaignPromotionCompatibilityPolicy } from '../../../domain/policies/campaign-promotion-compatibility.policy.js';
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
  AttachPromotionToCampaignCommand,
  type AttachPromotionToCampaignResult,
} from './attach-promotion-to-campaign.command.js';

@CommandHandler(AttachPromotionToCampaignCommand)
export class AttachPromotionToCampaignHandler
  implements
    ICommandHandler<
      AttachPromotionToCampaignCommand,
      AttachPromotionToCampaignResult
    >
{
  constructor(
    @Inject(PROMOTION_AUTHORIZATION_PORT)
    private readonly authorizationPort: PromotionAuthorizationPort,
    @Inject(CAMPAIGN_REPOSITORY_PORT)
    private readonly campaignRepository: CampaignRepository,
    @Inject(PROMOTION_REPOSITORY_PORT)
    private readonly promotionRepository: PromotionRepository,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(
    command: AttachPromotionToCampaignCommand,
  ): Promise<AttachPromotionToCampaignResult> {
    const { actorUserId, organizationId, campaignId, promotionId } =
      command.input;

    const campaign = await this.campaignRepository.findById(
      organizationId,
      campaignId,
    );
    if (!campaign) {
      throw new CampaignNotFoundError(campaignId);
    }

    const canManageCampaign = await this.authorizationPort.canManageResource({
      actorUserId,
      organizationId: campaign.organizationId,
      ownerBranchId: campaign.ownerBranchId,
      resource: 'CAMPAIGN',
    });
    if (!canManageCampaign) {
      throw new PromotionForbiddenError(
        'Actor is not authorized to manage this campaign.',
      );
    }

    const promotion = await this.promotionRepository.findById(
      organizationId,
      promotionId,
    );
    if (!promotion) {
      throw new PromotionNotFoundError(promotionId);
    }

    const canManagePromotion = await this.authorizationPort.canManageResource({
      actorUserId,
      organizationId: promotion.organizationId,
      ownerBranchId: promotion.ownerBranchId,
      resource: 'PROMOTION',
    });
    if (!canManagePromotion) {
      throw new PromotionForbiddenError(
        'Actor is not authorized to manage this promotion.',
      );
    }

    if (promotion.campaignId !== null && promotion.campaignId !== campaign.id) {
      throw new CampaignPromotionIncompatibilityError(
        PROMOTION_ERROR_CODE.CAMPAIGN_COMPATIBILITY_ALREADY_ATTACHED,
        `Promotion "${promotion.id}" is already attached to campaign "${promotion.campaignId}" and must be detached first.`,
      );
    }

    CampaignPromotionCompatibilityPolicy.assertCompatible(campaign, promotion);

    const now = this.clock.now();
    let updatedPromotion = promotion;
    if (promotion.campaignId !== campaign.id) {
      promotion.attachToCampaign(campaign.id, now);
      await this.promotionRepository.update(promotion);
      updatedPromotion =
        (await this.promotionRepository.findById(
          promotion.organizationId,
          promotion.id,
        )) ?? promotion;

      this.logger.info('Promotion attached to campaign', {
        event: 'promotion.campaign.promotion_attached',
        context: 'promotion',
        campaignId: campaign.id,
        promotionId: updatedPromotion.id,
        organizationId: campaign.organizationId,
        actorUserId,
      });
    }

    return {
      campaign: PromotionReadModelMapper.toCampaignReadModel(campaign, now),
      promotion: PromotionReadModelMapper.toPromotionReadModel(
        updatedPromotion,
        now,
        campaign,
      ),
    };
  }
}
