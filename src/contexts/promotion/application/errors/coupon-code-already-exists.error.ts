import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { PROMOTION_APPLICATION_ERROR_CODE } from './promotion-application-error-code.js';

export class CouponCodeAlreadyExistsError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.CONFLICT;
  override readonly code =
    PROMOTION_APPLICATION_ERROR_CODE.COUPON_CODE_ALREADY_EXISTS;

  constructor(code: string) {
    super(`Coupon code "${code}" already exists in this scope.`, {
      params: { code },
    });
  }
}
