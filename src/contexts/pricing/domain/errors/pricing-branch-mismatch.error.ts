import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { PRICING_ERROR_CODE } from './pricing-error-code.js';

export class PricingBranchMismatchError extends DomainError {
  override readonly category = ERROR_CATEGORY.CONFLICT;
  override readonly code = PRICING_ERROR_CODE.BRANCH_MISMATCH;

  constructor(expectedBranchId: string, actualBranchId: string) {
    super(
      `Offering branch "${actualBranchId}" does not match expected pricing branch "${expectedBranchId}".`,
      {
        params: { expectedBranchId, actualBranchId },
      },
    );
  }
}
