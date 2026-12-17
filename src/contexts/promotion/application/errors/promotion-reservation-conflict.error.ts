import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { PROMOTION_APPLICATION_ERROR_CODE } from './promotion-application-error-code.js';

export class PromotionReservationConflictError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.CONFLICT;
  override readonly code =
    PROMOTION_APPLICATION_ERROR_CODE.PROMOTION_RESERVATION_CONFLICT;

  constructor(message: string) {
    super(message);
  }
}
