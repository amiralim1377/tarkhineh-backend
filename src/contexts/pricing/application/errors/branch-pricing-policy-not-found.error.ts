import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { PRICING_APPLICATION_ERROR_CODE } from './pricing-application-error-code.js';

export class BranchPricingPolicyNotFoundError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.NOT_FOUND;
  override readonly code = PRICING_APPLICATION_ERROR_CODE.POLICY_NOT_FOUND;

  constructor(branchId: string) {
    super(`Pricing policy for branch "${branchId}" was not found.`, {
      params: { branchId },
    });
  }
}
