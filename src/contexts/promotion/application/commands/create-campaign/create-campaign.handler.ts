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
import type { CampaignReadModel } from '../../read-models/campaign.read-model.js';
import { PromotionScopeAndTargetValidatorService } from '../../services/promotion-scope-and-target-validator.service.js';
import {
  CreateCampaignCommand,
  CreateCampaignCommandResult,
} from './create-campaign.command.js';

@CommandHandler(CreateCampaignCommand)
export class CreateCampaignHandler implements ICommandHandler<
  CreateCampaignCommand,
  CreateCampaignCommandResult
> {
  constructor(
    @Inject(PROMOTION_AUTHORIZATION_PORT)
    private readonly authorizationPort: PromotionAuthorizationPort,
    @Inject(CAMPAIGN_REPOSITORY_PORT)
    private readonly campaignRepository: CampaignRepository,
    private readonly scopeValidator: PromotionScopeAndTargetValidatorService,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(
    command: CreateCampaignCommand,
  ): Promise<CreateCampaignCommandResult> {
    const {
      actorUserId,
      organizationId,
      ownerType,
      ownerBranchId = null,
      name,
      description,
      scopeType,
      selectedBranchIds,
      startsAt,
      endsAt,
      status,
    } = command.input;

    const allowed = await this.authorizationPort.canManageResource({
      actorUserId,
      organizationId,
      ownerBranchId,
      resource: 'CAMPAIGN',
    });

    if (!allowed) {
      throw new PromotionForbiddenError(
        'Actor is not authorized to create campaigns in this scope.',
      );
    }

    const now = this.clock.now();

    const campaign = Campaign.create({
      organizationId,
      ownerType,
      ownerBranchId,
      name,
      description,
      scopeType,
      selectedBranchIds,
      startsAt,
      endsAt,
      status,
      createdByUserId: actorUserId,
      now,
    });

    await this.scopeValidator.validateOrganizationAndBranches({
      organizationId: campaign.organizationId,
      ownerType: campaign.ownerType,
      ownerBranchId: campaign.ownerBranchId,
      scopeType: campaign.scope.scopeType,
      selectedBranchIds: campaign.scope.selectedBranchIds,
    });

    await this.campaignRepository.save(campaign);

    this.logger.info('Campaign created', {
      event: 'promotion.campaign.created',
      context: 'promotion',
      campaignId: campaign.id,
      organizationId: campaign.organizationId,
      ownerType: campaign.ownerType,
      ownerBranchId: campaign.ownerBranchId,
      actorUserId,
    });

    return PromotionReadModelMapper.toCampaignReadModel(campaign, now);
  }
}
