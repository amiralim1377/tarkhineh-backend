import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import { PRICING_ERROR_CODE } from './pricing-error-code.js';

export class PricingOfferingNotOrderableError extends DomainError {
  override readonly code = PRICING_ERROR_CODE.OFFERING_NOT_ORDERABLE;

  constructor(branchMenuItemId: string, reason: string) {
    super(
      `Menu offering "${branchMenuItemId}" is not orderable for pricing (${reason}).`,
      {
        params: { branchMenuItemId, reason },
      },
    );
  }
}
