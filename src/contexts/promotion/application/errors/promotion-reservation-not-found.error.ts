import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { PROMOTION_APPLICATION_ERROR_CODE } from './promotion-application-error-code.js';

export class PromotionReservationNotFoundError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.NOT_FOUND;
  override readonly code =
    PROMOTION_APPLICATION_ERROR_CODE.PROMOTION_RESERVATION_NOT_FOUND;

  constructor(reservationKey: string) {
    super(`No promotion usage reservations found for key "${reservationKey}".`, {
      params: { reservationKey },
    });
  }
}
