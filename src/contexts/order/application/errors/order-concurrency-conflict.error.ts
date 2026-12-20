import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { ORDER_APPLICATION_ERROR_CODE } from './order-application-error-code.js';

export class OrderConcurrencyConflictAppError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.CONFLICT;

  override readonly code = ORDER_APPLICATION_ERROR_CODE.CONCURRENCY_CONFLICT;

  constructor(orderId: string) {
    super(`Order "${orderId}" was modified concurrently; please retry.`);
  }
}
