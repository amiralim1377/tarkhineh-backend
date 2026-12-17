import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { PROMOTION_APPLICATION_ERROR_CODE } from './promotion-application-error-code.js';

export class PromotionBranchNotFoundError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.NOT_FOUND;
  override readonly code = PROMOTION_APPLICATION_ERROR_CODE.BRANCH_NOT_FOUND;

  constructor(branchId: string) {
    super(`Branch "${branchId}" was not found.`, {
      params: { branchId },
    });
  }
}
