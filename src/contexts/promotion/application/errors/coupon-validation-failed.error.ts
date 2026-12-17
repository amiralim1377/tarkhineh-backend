import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import type { EligibilityRejectionReason } from '../../domain/types/eligibility-rejection-reason.type.js';
import { PROMOTION_APPLICATION_ERROR_CODE } from './promotion-application-error-code.js';

export class CouponValidationFailedError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.BUSINESS_RULE;
  override readonly code =
    PROMOTION_APPLICATION_ERROR_CODE.COUPON_VALIDATION_FAILED;

  constructor(code: string, reason: EligibilityRejectionReason) {
    super(`Coupon "${code}" failed validation: ${reason}.`, {
      params: { code, reason },
    });
  }
}
