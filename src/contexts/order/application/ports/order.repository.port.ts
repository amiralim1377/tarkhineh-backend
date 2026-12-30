import type { TransactionContext } from '../../../../shared/application/ports/transaction-runner.port.js';
import type { Order } from '../../domain/entities/order.entity.js';

export const ORDER_REPOSITORY_PORT = Symbol('ORDER_REPOSITORY_PORT');

export class DuplicateOrderIdempotencyError extends Error {
  constructor(
    readonly customerId: string,
    readonly idempotencyKey: string,
  ) {
    super(
      `Duplicate Order idempotency key "${idempotencyKey}" for customer "${customerId}".`,
    );
    this.name = DuplicateOrderIdempotencyError.name;
  }
}

export class DuplicateOrderCartError extends Error {
  constructor(readonly sourceCartId: string) {
    super(`An order already exists for cart "${sourceCartId}".`);
    this.name = DuplicateOrderCartError.name;
  }
}

export class DuplicateOrderQuoteError extends Error {
  constructor(readonly pricingQuoteId: string) {
    super(`An order already exists for price quote "${pricingQuoteId}".`);
    this.name = DuplicateOrderQuoteError.name;
  }
}

export class DuplicateOrderNumberError extends Error {
  constructor(readonly orderNumber: string) {
    super(`Order number "${orderNumber}" already exists.`);
    this.name = DuplicateOrderNumberError.name;
  }
}

export class OrderConcurrencyConflictError extends Error {
  constructor(
    readonly orderId: string,
    readonly expectedVersion: number,
  ) {
    super(
      `Order "${orderId}" was modified concurrently (expected version ${expectedVersion}).`,
    );
    this.name = OrderConcurrencyConflictError.name;
  }
}

export interface OrderRepository {
  findById(
    orderId: string,
    transactionContext?: TransactionContext,
  ): Promise<Order | null>;

  findByIdForUpdate(
    orderId: string,
    transactionContext: TransactionContext,
  ): Promise<Order | null>;

  findByOrderNumber(
    orderNumber: string,
    transactionContext?: TransactionContext,
  ): Promise<Order | null>;

  findByIdempotencyKey(
    customerId: string,
    idempotencyKey: string,
    transactionContext?: TransactionContext,
  ): Promise<Order | null>;

  findBySourceCartId(
    sourceCartId: string,
    transactionContext?: TransactionContext,
  ): Promise<Order | null>;

  save(order: Order, transactionContext?: TransactionContext): Promise<void>;

  update(
    order: Order,
    expectedVersion: number,
    transactionContext?: TransactionContext,
  ): Promise<void>;
}
