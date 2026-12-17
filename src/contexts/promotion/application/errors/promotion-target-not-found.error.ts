import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { PROMOTION_APPLICATION_ERROR_CODE } from './promotion-application-error-code.js';

export class PromotionTargetNotFoundError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.NOT_FOUND;
  override readonly code =
    PROMOTION_APPLICATION_ERROR_CODE.TARGET_REFERENCE_NOT_FOUND;

  constructor(referenceType: string, referenceId: string) {
    super(
      `Referenced menu target "${referenceType}:${referenceId}" was not found in this organization.`,
      { params: { referenceType, referenceId } },
    );
  }
}
