import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { PRICING_APPLICATION_ERROR_CODE } from './pricing-application-error-code.js';

export class BranchPricingPolicyConcurrencyConflictError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.CONFLICT;
  override readonly code =
    PRICING_APPLICATION_ERROR_CODE.POLICY_CONCURRENCY_CONFLICT;

  constructor(branchId: string) {
    super(
      `Pricing policy for branch "${branchId}" was modified concurrently. Please retry.`,
      { params: { branchId } },
    );
  }
}
