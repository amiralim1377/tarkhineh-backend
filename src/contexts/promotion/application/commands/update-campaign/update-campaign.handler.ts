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
import { CampaignPromotionCompatibilityPolicy } from '../../../domain/policies/campaign-promotion-compatibility.policy.js';
import { CampaignContainsIncompatiblePromotionsError } from '../../errors/campaign-contains-incompatible-promotions.error.js';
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
import { PromotionScopeAndTargetValidatorService } from '../../services/promotion-scope-and-target-validator.service.js';
import { UpdateCampaignCommand } from './update-campaign.command.js';
import type { UpdateCampaignCommandResult } from './update-campaign.command.js';
import {
  PROMOTION_UNIT_OF_WORK,
  type PromotionUnitOfWork,
} from '../../ports/promotion-unit-of-work.port.js';

@CommandHandler(UpdateCampaignCommand)
export class UpdateCampaignHandler implements ICommandHandler<
  UpdateCampaignCommand,
  UpdateCampaignCommandResult
> {
  constructor(
    @Inject(PROMOTION_AUTHORIZATION_PORT)
    private readonly authorizationPort: PromotionAuthorizationPort,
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

  async execute(
    command: UpdateCampaignCommand,
  ): Promise<UpdateCampaignCommandResult> {
    const {
      actorUserId,
      organizationId,
      campaignId,
      name,
      description,
      scopeType,
      selectedBranchIds,
      startsAt,
      endsAt,
    } = command.input;

    const initialCampaign = await this.campaignRepository.findById(
      organizationId,
      campaignId,
    );
    if (!initialCampaign) {
      throw new CampaignNotFoundError(campaignId);
    }

    const allowed = await this.authorizationPort.canManageResource({
      actorUserId,
      organizationId: initialCampaign.organizationId,
      ownerBranchId: initialCampaign.ownerBranchId,
      resource: 'CAMPAIGN',
    });

    if (!allowed) {
      throw new PromotionForbiddenError(
        'Actor is not authorized to update this campaign.',
      );
    }

    const now = this.clock.now();

    initialCampaign.update({
      name,
      description,
      scopeType,
      selectedBranchIds,
      startsAt,
      endsAt,
      now,
    });

    await this.scopeValidator.validateOrganizationAndBranches({
      organizationId: initialCampaign.organizationId,
      ownerType: initialCampaign.ownerType,
      ownerBranchId: initialCampaign.ownerBranchId,
      scopeType: initialCampaign.scope.scopeType,
      selectedBranchIds: initialCampaign.scope.selectedBranchIds,
    });

    await this.unitOfWork.execute(
      async ({ campaignRepository, promotionRepository }) => {
        const campaign = await campaignRepository.findAndLockCampaign(
          organizationId,
          campaignId,
        );

        if (!campaign) {
          throw new CampaignNotFoundError(campaignId);
        }

        const attachedPromotions =
          await promotionRepository.findAndLockAttachedPromotions(
            campaign.organizationId,
            campaign.id,
          );

        campaign.update({
          name,
          description,
          scopeType,
          selectedBranchIds,
          startsAt,
          endsAt,
          now,
        });

        for (const promotion of attachedPromotions) {
          if (promotion.isArchived()) {
            continue;
          }

          try {
            CampaignPromotionCompatibilityPolicy.assertCompatible(
              campaign,
              promotion,
            );
          } catch (error) {
            const reason =
              error instanceof CampaignPromotionIncompatibilityError
                ? error.message
                : 'Incompatible scope or schedule.';

            throw new CampaignContainsIncompatiblePromotionsError(
              campaign.id,
              promotion.id,
              reason,
            );
          }
        }

        await campaignRepository.updateCampaign(campaign);
      },
    );

    const reloaded =
      (await this.campaignRepository.findById(organizationId, campaignId)) ??
      initialCampaign;

    this.logger.info('Campaign updated', {
      event: 'promotion.campaign.updated',
      context: 'promotion',
      campaignId: reloaded.id,
      organizationId: reloaded.organizationId,
      version: reloaded.version,
      actorUserId,
    });

    return PromotionReadModelMapper.toCampaignReadModel(reloaded, now);
  }
}
