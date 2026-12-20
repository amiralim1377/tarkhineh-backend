import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import type { OrderLifecycleActorType } from '../types/order-lifecycle-actor-type.type.js';
import type { OrderStatus } from '../types/order-status.type.js';
import { ORDER_ERROR_CODE } from './order-error-code.js';

export class OrderCancellationNotAllowedError extends DomainError {
  override readonly category = ERROR_CATEGORY.CONFLICT;

  override readonly code = ORDER_ERROR_CODE.CANCELLATION_NOT_ALLOWED;

  constructor(currentStatus: OrderStatus, actorType: OrderLifecycleActorType) {
    super(
      `Order in status "${currentStatus}" cannot be cancelled by "${actorType}".`,
    );
  }
}
