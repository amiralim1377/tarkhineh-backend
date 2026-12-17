import type { Clock } from '../../../../shared/application/ports/clock.port.js';
import type { LoggerPort } from '../../../../shared/application/ports/logger.port.js';
import type { Campaign } from '../../domain/entities/campaign.entity.js';
import { CampaignNotFoundError } from '../errors/campaign-not-found.error.js';
import { PromotionForbiddenError } from '../errors/promotion-forbidden.error.js';
import { PromotionReadModelMapper } from '../mappers/promotion-read-model.mapper.js';
import type { CampaignRepository } from '../ports/campaign.repository.port.js';
import type { PromotionAuthorizationPort } from '../ports/promotion-authorization.port.js';
import type { CampaignReadModel } from '../read-models/campaign.read-model.js';

export async function transitionCampaignStatus(params: {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly campaignId: string;
  readonly action: 'enabled' | 'paused' | 'archived';
  readonly transition: (campaign: Campaign, now: Date) => void;
  readonly authorizationPort: PromotionAuthorizationPort;
  readonly campaignRepository: CampaignRepository;
  readonly clock: Clock;
  readonly logger: LoggerPort;
}): Promise<CampaignReadModel> {
  const campaign = await params.campaignRepository.findById(
    params.organizationId,
    params.campaignId,
  );
  if (!campaign) {
    throw new CampaignNotFoundError(params.campaignId);
  }

  const allowed = await params.authorizationPort.canManageResource({
    actorUserId: params.actorUserId,
    organizationId: campaign.organizationId,
    ownerBranchId: campaign.ownerBranchId,
    resource: 'CAMPAIGN',
  });

  if (!allowed) {
    throw new PromotionForbiddenError(
      'Actor is not authorized to manage this campaign.',
    );
  }

  const now = params.clock.now();
  const previousStatus = campaign.status;
  params.transition(campaign, now);

  if (campaign.status !== previousStatus) {
    await params.campaignRepository.update(campaign);
  }

  const reloaded =
    (await params.campaignRepository.findById(
      campaign.organizationId,
      campaign.id,
    )) ?? campaign;

  params.logger.info(`Campaign ${params.action}`, {
    event: `promotion.campaign.${params.action}`,
    context: 'promotion',
    campaignId: reloaded.id,
    organizationId: reloaded.organizationId,
    status: reloaded.status,
    actorUserId: params.actorUserId,
  });

  return PromotionReadModelMapper.toCampaignReadModel(reloaded, now);
}
