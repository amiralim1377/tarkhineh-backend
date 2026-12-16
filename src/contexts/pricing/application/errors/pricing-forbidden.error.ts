import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { PRICING_APPLICATION_ERROR_CODE } from './pricing-application-error-code.js';

export class PricingForbiddenError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.AUTHORIZATION;
  override readonly code = PRICING_APPLICATION_ERROR_CODE.FORBIDDEN;

  constructor(message: string = 'Actor is not authorized for this pricing operation.') {
    super(message);
  }
}
