import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { ORDER_APPLICATION_ERROR_CODE } from './order-application-error-code.js';

export class OrderIdempotencyConflictError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.CONFLICT;

  override readonly code = ORDER_APPLICATION_ERROR_CODE.IDEMPOTENCY_CONFLICT;

  constructor(idempotencyKey: string) {
    super(
      `Idempotency key "${idempotencyKey}" was already used with different checkout parameters.`,
    );
  }
}
