import type { Clock } from '../../../../shared/application/ports/clock.port.js';
import type { LoggerPort } from '../../../../shared/application/ports/logger.port.js';
import type { Promotion } from '../../domain/entities/promotion.entity.js';
import { PromotionNotFoundError } from '../errors/promotion-not-found.error.js';
import { PromotionForbiddenError } from '../errors/promotion-forbidden.error.js';
import { PromotionReadModelMapper } from '../mappers/promotion-read-model.mapper.js';
import type { CampaignRepository } from '../ports/campaign.repository.port.js';
import type { PromotionAuthorizationPort } from '../ports/promotion-authorization.port.js';
import type { PromotionRepository } from '../ports/promotion.repository.port.js';
import type { PromotionReadModel } from '../read-models/promotion.read-model.js';

export async function transitionPromotionStatus(params: {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly promotionId: string;
  readonly action: 'enabled' | 'paused' | 'archived';
  readonly transition: (promotion: Promotion, now: Date) => void;
  readonly authorizationPort: PromotionAuthorizationPort;
  readonly promotionRepository: PromotionRepository;
  readonly campaignRepository: CampaignRepository;
  readonly clock: Clock;
  readonly logger: LoggerPort;
}): Promise<PromotionReadModel> {
  const promotion = await params.promotionRepository.findById(
    params.organizationId,
    params.promotionId,
  );
  if (!promotion) {
    throw new PromotionNotFoundError(params.promotionId);
  }

  const allowed = await params.authorizationPort.canManageResource({
    actorUserId: params.actorUserId,
    organizationId: promotion.organizationId,
    ownerBranchId: promotion.ownerBranchId,
    resource: 'PROMOTION',
  });

  if (!allowed) {
    throw new PromotionForbiddenError(
      'Actor is not authorized to manage this promotion.',
    );
  }

  const now = params.clock.now();
  const previousStatus = promotion.status;
  params.transition(promotion, now);

  if (promotion.status !== previousStatus) {
    await params.promotionRepository.update(promotion);
  }

  const reloaded =
    (await params.promotionRepository.findById(
      promotion.organizationId,
      promotion.id,
    )) ?? promotion;

  const parentCampaign = reloaded.campaignId
    ? await params.campaignRepository.findById(
        reloaded.organizationId,
        reloaded.campaignId,
      )
    : null;

  params.logger.info(`Promotion ${params.action}`, {
    event: `promotion.promotion.${params.action}`,
    context: 'promotion',
    promotionId: reloaded.id,
    organizationId: reloaded.organizationId,
    status: reloaded.status,
    actorUserId: params.actorUserId,
  });

  return PromotionReadModelMapper.toPromotionReadModel(
    reloaded,
    now,
    parentCampaign,
  );
}
