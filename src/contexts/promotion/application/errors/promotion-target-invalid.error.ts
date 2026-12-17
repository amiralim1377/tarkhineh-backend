import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { PROMOTION_APPLICATION_ERROR_CODE } from './promotion-application-error-code.js';

export class PromotionTargetInvalidError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.BUSINESS_RULE;
  override readonly code =
    PROMOTION_APPLICATION_ERROR_CODE.TARGET_REFERENCE_INVALID;

  constructor(message: string) {
    super(message);
  }
}
