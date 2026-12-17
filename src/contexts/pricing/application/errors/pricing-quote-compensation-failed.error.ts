import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { PRICING_APPLICATION_ERROR_CODE } from './pricing-application-error-code.js';

export class PricingQuoteCompensationFailedError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.DEPENDENCY_UNAVAILABLE;
  override readonly code = PRICING_APPLICATION_ERROR_CODE.COMPENSATION_FAILED;

  constructor(
    quoteId: string,
    reservationKey: string,
    compensationRecordId: string,
  ) {
    super(
      `Quote "${quoteId}" failed to persist and synchronous release of reservation "${reservationKey}" failed; queued for compensation recovery (${compensationRecordId}).`,
      {
        params: { quoteId, reservationKey, compensationRecordId },
      },
    );
  }
}
