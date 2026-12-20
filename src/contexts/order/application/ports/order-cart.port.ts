import type { TransactionContext } from '../../../../shared/application/ports/transaction-runner.port.js';

export const ORDER_CART_PORT = Symbol('ORDER_CART_PORT');

export type OrderCheckoutCartStatus =
  | 'ACTIVE'
  | 'CONVERTED'
  | 'MERGED'
  | 'REPLACED'
  | 'EXPIRED'
  | 'ABANDONED';

export interface OrderCheckoutCartItemSnapshot {
  readonly branchMenuItemId: string;
  readonly quantity: number;
}

export interface OrderCheckoutCartSnapshot {
  readonly cartId: string;
  readonly customerUserId: string | null;
  readonly branchId: string | null;
  readonly status: OrderCheckoutCartStatus;
  readonly convertedToOrderId: string | null;
  readonly version: number;
  readonly items: readonly OrderCheckoutCartItemSnapshot[];
}

export class OrderCartNotFoundPortError extends Error {
  constructor(readonly cartId?: string) {
    super(
      cartId
        ? `Checkout cart "${cartId}" was not found.`
        : 'No active checkout cart was found for the customer.',
    );
    this.name = OrderCartNotFoundPortError.name;
  }
}

export class OrderCartOwnerMismatchPortError extends Error {
  constructor(
    readonly cartId: string,
    readonly customerUserId: string,
  ) {
    super(
      `Checkout cart "${cartId}" does not belong to customer "${customerUserId}".`,
    );
    this.name = OrderCartOwnerMismatchPortError.name;
  }
}

export class OrderCartConcurrencyConflictPortError extends Error {
  constructor(readonly cartId: string) {
    super(`Checkout cart "${cartId}" was modified concurrently.`);
    this.name = OrderCartConcurrencyConflictPortError.name;
  }
}

export class OrderCartInvalidStatePortError extends Error {
  constructor(
    readonly cartId: string,
    readonly status: OrderCheckoutCartStatus,
    message: string,
  ) {
    super(message);
    this.name = OrderCartInvalidStatePortError.name;
  }
}

export interface MarkOrderCartConvertedInput {
  readonly cartId: string;
  readonly customerUserId: string;
  readonly orderId: string;
  readonly expectedVersion: number;
}

export interface OrderCartPort {
  findCheckoutCartForCustomer(
    input: {
      readonly customerUserId: string;
      readonly cartId?: string | null;
    },
    transactionContext?: TransactionContext,
  ): Promise<OrderCheckoutCartSnapshot | null>;

  markCartConverted(
    input: MarkOrderCartConvertedInput,
    transactionContext: TransactionContext,
  ): Promise<void>;
}
