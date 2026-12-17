import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { PRICING_APPLICATION_ERROR_CODE } from './pricing-application-error-code.js';

export class PricingPromotionCouponRejectedError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.BUSINESS_RULE;
  override readonly code = PRICING_APPLICATION_ERROR_CODE.COUPON_REJECTED;

  constructor(couponCode: string, reason: string) {
    super(`Coupon "${couponCode}" could not be applied: ${reason}`, {
      params: { couponCode, reason },
    });
  }
}
