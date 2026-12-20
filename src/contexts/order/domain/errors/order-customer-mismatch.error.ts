import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { ORDER_ERROR_CODE } from './order-error-code.js';

export class OrderCustomerMismatchError extends DomainError {
  override readonly category = ERROR_CATEGORY.AUTHORIZATION;

  override readonly code = ORDER_ERROR_CODE.CUSTOMER_MISMATCH;

  constructor(orderId: string, customerId: string) {
    super(
      `Order "${orderId}" does not belong to customer "${customerId}".`,
    );
  }
}
