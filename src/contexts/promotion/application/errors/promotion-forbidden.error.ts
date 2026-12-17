import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { PROMOTION_APPLICATION_ERROR_CODE } from './promotion-application-error-code.js';

export class PromotionForbiddenError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.AUTHORIZATION;
  override readonly code = PROMOTION_APPLICATION_ERROR_CODE.FORBIDDEN;

  constructor(
    message: string = 'Actor is not authorized for this promotion operation.',
  ) {
    super(message);
  }
}
