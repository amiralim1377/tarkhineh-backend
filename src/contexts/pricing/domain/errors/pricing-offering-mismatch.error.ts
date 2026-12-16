import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { PRICING_ERROR_CODE } from './pricing-error-code.js';

export class PricingOfferingMismatchError extends DomainError {
  override readonly category = ERROR_CATEGORY.CONFLICT;
  override readonly code = PRICING_ERROR_CODE.OFFERING_MISMATCH;

  constructor(
    expectedBranchMenuItemId: string,
    actualBranchMenuItemId: string,
  ) {
    super(
      `Resolved offering "${actualBranchMenuItemId}" does not match requested branch menu item "${expectedBranchMenuItemId}".`,
      {
        params: { expectedBranchMenuItemId, actualBranchMenuItemId },
      },
    );
  }
}
