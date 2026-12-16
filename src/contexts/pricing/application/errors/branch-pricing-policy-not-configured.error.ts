import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { PRICING_APPLICATION_ERROR_CODE } from './pricing-application-error-code.js';

export class BranchPricingPolicyNotConfiguredError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.BUSINESS_RULE;
  override readonly code =
    PRICING_APPLICATION_ERROR_CODE.POLICY_NOT_CONFIGURED;

  constructor(branchId: string) {
    super(
      `Pricing policy for branch "${branchId}" must be configured before issuing an authoritative price quote.`,
      {
        params: { branchId },
      },
    );
  }
}
