import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { PROMOTION_APPLICATION_ERROR_CODE } from './promotion-application-error-code.js';

export class PromotionHasCouponsError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.BUSINESS_RULE;
  override readonly code = PROMOTION_APPLICATION_ERROR_CODE.PROMOTION_HAS_COUPONS;

  constructor(promotionId: string) {
    super(
      `Promotion "${promotionId}" cannot switch to AUTOMATIC-only activation mode while active or paused coupons exist.`,
      { params: { promotionId } },
    );
  }
}
