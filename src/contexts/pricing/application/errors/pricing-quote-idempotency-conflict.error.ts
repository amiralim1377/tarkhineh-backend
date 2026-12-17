import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { PRICING_APPLICATION_ERROR_CODE } from './pricing-application-error-code.js';

export class PricingQuoteIdempotencyConflictError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.CONFLICT;
  override readonly code =
    PRICING_APPLICATION_ERROR_CODE.QUOTE_IDEMPOTENCY_CONFLICT;

  constructor(
    message: string = 'Idempotency-Key was reused with a different quote request payload.',
  ) {
    super(message);
  }
}
