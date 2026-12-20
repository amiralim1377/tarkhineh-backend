import type { TransactionContext } from '../../../shared/application/ports/transaction-runner.port.js';

export const CART_CHECKOUT_SERVICE = Symbol('CART_CHECKOUT_SERVICE');

export type CartCheckoutStatus =
  | 'ACTIVE'
  | 'CONVERTED'
  | 'MERGED'
  | 'REPLACED'
  | 'EXPIRED'
  | 'ABANDONED';

export interface CartCheckoutItemSnapshot {
  readonly branchMenuItemId: string;
  readonly quantity: number;
}

export interface CartCheckoutSnapshot {
  readonly cartId: string;
  readonly customerUserId: string | null;
  readonly branchId: string | null;
  readonly status: CartCheckoutStatus;
  readonly convertedToOrderId: string | null;
  readonly version: number;
  readonly items: readonly CartCheckoutItemSnapshot[];
}

export class CartCheckoutOwnerMismatchError extends Error {
  constructor(
    readonly cartId: string,
    readonly customerUserId: string,
  ) {
    super(
      `Cart "${cartId}" does not belong to customer "${customerUserId}".`,
    );
    this.name = CartCheckoutOwnerMismatchError.name;
  }
}

export class CartCheckoutNotFoundError extends Error {
  constructor(readonly cartId: string) {
    super(`Cart "${cartId}" was not found.`);
    this.name = CartCheckoutNotFoundError.name;
  }
}

export class CartCheckoutInvalidStateError extends Error {
  constructor(
    readonly cartId: string,
    readonly status: CartCheckoutStatus,
    message: string,
  ) {
    super(message);
    this.name = CartCheckoutInvalidStateError.name;
  }
}

export class CartCheckoutConcurrencyConflictError extends Error {
  constructor(readonly cartId: string) {
    super(`Cart "${cartId}" was modified concurrently during checkout.`);
    this.name = CartCheckoutConcurrencyConflictError.name;
  }
}

export interface FindCheckoutCartForCustomerInput {
  readonly customerUserId: string;
  readonly cartId?: string | null;
}

export interface MarkCartAsConvertedInput {
  readonly cartId: string;
  readonly customerUserId: string;
  readonly orderId: string;
  readonly expectedVersion?: number;
}

export interface CartCheckoutService {
  findCheckoutCartForCustomer(
    input: FindCheckoutCartForCustomerInput,
    transactionContext?: TransactionContext,
  ): Promise<CartCheckoutSnapshot | null>;

  markCartAsConverted(
    input: MarkCartAsConvertedInput,
    transactionContext: TransactionContext,
  ): Promise<void>;
}
