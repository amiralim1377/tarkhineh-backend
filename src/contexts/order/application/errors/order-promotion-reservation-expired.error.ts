import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { ORDER_APPLICATION_ERROR_CODE } from './order-application-error-code.js';

export class OrderPromotionReservationExpiredError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.CONFLICT;

  override readonly code =
    ORDER_APPLICATION_ERROR_CODE.PROMOTION_RESERVATION_EXPIRED;

  constructor(orderId: string, reservationKey: string) {
    super(
      `Promotion reservation "${reservationKey}" for order "${orderId}" is expired or unavailable for confirmation.`,
    );
  }
}
