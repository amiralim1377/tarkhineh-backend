import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { PRICING_APPLICATION_ERROR_CODE } from './pricing-application-error-code.js';

export class PriceQuoteNotFoundError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.NOT_FOUND;
  override readonly code = PRICING_APPLICATION_ERROR_CODE.QUOTE_NOT_FOUND;

  constructor(quoteId: string) {
    super(`Price quote "${quoteId}" was not found.`, {
      params: { quoteId },
    });
  }
}
