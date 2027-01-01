import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { ORDER_APPLICATION_ERROR_CODE } from './order-application-error-code.js';

export class OrderCheckoutPriceChangedError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.CONFLICT;

  override readonly code = ORDER_APPLICATION_ERROR_CODE.CHECKOUT_PRICE_CHANGED;

  constructor(input: {
    readonly expectedFinalTotalInToman: number;
    readonly actualFinalTotalInToman: number;
  }) {
    super(
      `Checkout total changed from ${input.expectedFinalTotalInToman} to ${input.actualFinalTotalInToman} Toman.`,
      {
        params: {
          expectedFinalTotalInToman: input.expectedFinalTotalInToman,
          actualFinalTotalInToman: input.actualFinalTotalInToman,
        },
      },
    );
  }
}
