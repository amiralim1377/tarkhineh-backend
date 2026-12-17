import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { PROMOTION_APPLICATION_ERROR_CODE } from './promotion-application-error-code.js';

export class CouponNotFoundError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.NOT_FOUND;
  override readonly code = PROMOTION_APPLICATION_ERROR_CODE.COUPON_NOT_FOUND;

  constructor(couponId: string) {
    super(`Coupon "${couponId}" was not found.`, {
      params: { couponId },
    });
  }
}
