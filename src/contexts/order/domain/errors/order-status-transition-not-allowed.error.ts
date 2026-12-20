import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import type { OrderStatus } from '../types/order-status.type.js';
import { ORDER_ERROR_CODE } from './order-error-code.js';

export class OrderStatusTransitionNotAllowedError extends DomainError {
  override readonly category = ERROR_CATEGORY.CONFLICT;

  override readonly code = ORDER_ERROR_CODE.STATUS_TRANSITION_NOT_ALLOWED;

  constructor(currentStatus: OrderStatus, targetStatus: OrderStatus) {
    super(
      `Order status cannot transition from "${currentStatus}" to "${targetStatus}".`,
    );
  }
}
