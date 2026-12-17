import type { Clock } from '../../../../shared/application/ports/clock.port.js';
import type { LoggerPort } from '../../../../shared/application/ports/logger.port.js';
import type { Coupon } from '../../domain/entities/coupon.entity.js';
import { InvalidCouponDataError } from '../../domain/errors/invalid-coupon-data.error.js';
import { PROMOTION_ERROR_CODE } from '../../domain/errors/promotion-error-code.js';
import { CouponNotFoundError } from '../errors/coupon-not-found.error.js';
import { PromotionForbiddenError } from '../errors/promotion-forbidden.error.js';
import { PromotionNotFoundError } from '../errors/promotion-not-found.error.js';
import { PromotionReadModelMapper } from '../mappers/promotion-read-model.mapper.js';
import type { CouponRepository } from '../ports/coupon.repository.port.js';
import type { PromotionAuthorizationPort } from '../ports/promotion-authorization.port.js';
import type { PromotionRepository } from '../ports/promotion.repository.port.js';
import type { CouponReadModel } from '../read-models/coupon.read-model.js';

export async function transitionCouponStatus(params: {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly couponId: string;
  readonly action: 'enabled' | 'paused' | 'archived';
  readonly transition: (coupon: Coupon, now: Date) => void;
  readonly requireNonArchivedPromotion?: boolean;
  readonly authorizationPort: PromotionAuthorizationPort;
  readonly couponRepository: CouponRepository;
  readonly promotionRepository: PromotionRepository;
  readonly clock: Clock;
  readonly logger: LoggerPort;
}): Promise<CouponReadModel> {
  const coupon = await params.couponRepository.findById(
    params.organizationId,
    params.couponId,
  );
  if (!coupon) {
    throw new CouponNotFoundError(params.couponId);
  }

  const allowed = await params.authorizationPort.canManageResource({
    actorUserId: params.actorUserId,
    organizationId: coupon.organizationId,
    ownerBranchId: coupon.ownerBranchId,
    resource: 'COUPON',
  });
  if (!allowed) {
    throw new PromotionForbiddenError(
      'Actor is not authorized to manage this coupon.',
    );
  }

  if (params.requireNonArchivedPromotion) {
    const promotion = await params.promotionRepository.findById(
      coupon.organizationId,
      coupon.promotionId,
    );
    if (!promotion) {
      throw new PromotionNotFoundError(coupon.promotionId);
    }
    if (promotion.isArchived()) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.ARCHIVED_CANNOT_BE_MODIFIED,
        'Cannot enable a coupon whose parent promotion is archived.',
      );
    }
  }

  const now = params.clock.now();
  const previousStatus = coupon.status;
  params.transition(coupon, now);

  if (coupon.status !== previousStatus) {
    await params.couponRepository.update(coupon);
  }

  const reloaded =
    (await params.couponRepository.findById(
      coupon.organizationId,
      coupon.id,
    )) ?? coupon;

  params.logger.info(`Coupon ${params.action}`, {
    event: `promotion.coupon.${params.action}`,
    context: 'promotion',
    couponId: reloaded.id,
    promotionId: reloaded.promotionId,
    organizationId: reloaded.organizationId,
    status: reloaded.status,
    actorUserId: params.actorUserId,
  });

  return PromotionReadModelMapper.toCouponReadModel(reloaded, now);
}
