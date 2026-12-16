import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { PRICING_ERROR_CODE } from './pricing-error-code.js';

export class PricingOfferingNotFoundError extends DomainError {
  override readonly category = ERROR_CATEGORY.NOT_FOUND;
  override readonly code = PRICING_ERROR_CODE.OFFERING_NOT_FOUND;

  constructor(branchMenuItemId: string) {
    super(`Menu offering "${branchMenuItemId}" was not found for pricing.`, {
      params: { branchMenuItemId },
    });
  }
}
