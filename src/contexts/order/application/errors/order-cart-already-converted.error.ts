import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { ORDER_APPLICATION_ERROR_CODE } from './order-application-error-code.js';

export class OrderCartAlreadyConvertedError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.CONFLICT;

  override readonly code = ORDER_APPLICATION_ERROR_CODE.CART_ALREADY_CONVERTED;

  constructor(cartId: string, existingOrderId: string | null) {
    super(
      existingOrderId
        ? `Cart "${cartId}" was already converted to order "${existingOrderId}".`
        : `Cart "${cartId}" was already converted to an order.`,
    );
  }
}
