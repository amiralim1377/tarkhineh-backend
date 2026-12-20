import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { ORDER_APPLICATION_ERROR_CODE } from './order-application-error-code.js';

export class OrderPricingQuoteInvalidError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.BUSINESS_RULE;

  override readonly code = ORDER_APPLICATION_ERROR_CODE.PRICING_QUOTE_INVALID;

  constructor(message: string) {
    super(message);
  }
}
