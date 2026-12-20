import { Inject, Injectable } from '@nestjs/common';

import type { TransactionContext } from '../../../../shared/application/ports/transaction-runner.port.js';
import {
  CART_CHECKOUT_SERVICE,
  CartCheckoutConcurrencyConflictError,
  CartCheckoutInvalidStateError,
  CartCheckoutNotFoundError,
  CartCheckoutOwnerMismatchError,
  type CartCheckoutService,
} from '../../../cart/contracts/cart-checkout.contract.js';
import { OrderCartNotFoundError } from '../../application/errors/order-cart-not-found.error.js';
import {
  OrderCartConcurrencyConflictPortError,
  OrderCartInvalidStatePortError,
  OrderCartNotFoundPortError,
  OrderCartOwnerMismatchPortError,
  type MarkOrderCartConvertedInput,
  type OrderCartPort,
  type OrderCheckoutCartSnapshot,
} from '../../application/ports/order-cart.port.js';

@Injectable()
export class CartContextOrderCartAdapter implements OrderCartPort {
  constructor(
    @Inject(CART_CHECKOUT_SERVICE)
    private readonly cartCheckoutService: CartCheckoutService,
  ) {}

  async findCheckoutCartForCustomer(
    input: {
      readonly customerUserId: string;
      readonly cartId?: string | null;
    },
    transactionContext?: TransactionContext,
  ): Promise<OrderCheckoutCartSnapshot | null> {
    try {
      const snapshot =
        await this.cartCheckoutService.findCheckoutCartForCustomer(
          input,
          transactionContext,
        );
      return snapshot;
    } catch (error) {
      if (error instanceof CartCheckoutOwnerMismatchError) {
        throw new OrderCartOwnerMismatchPortError(
          error.cartId,
          error.customerUserId,
        );
      }
      throw error;
    }
  }

  async markCartConverted(
    input: MarkOrderCartConvertedInput,
    transactionContext: TransactionContext,
  ): Promise<void> {
    try {
      await this.cartCheckoutService.markCartAsConverted(
        input,
        transactionContext,
      );
    } catch (error) {
      if (error instanceof CartCheckoutOwnerMismatchError) {
        throw new OrderCartOwnerMismatchPortError(
          error.cartId,
          error.customerUserId,
        );
      }
      if (error instanceof CartCheckoutNotFoundError) {
        throw new OrderCartNotFoundError(error.cartId);
      }
      if (error instanceof CartCheckoutConcurrencyConflictError) {
        throw new OrderCartConcurrencyConflictPortError(error.cartId);
      }
      if (error instanceof CartCheckoutInvalidStateError) {
        throw new OrderCartInvalidStatePortError(
          error.cartId,
          error.status,
          error.message,
        );
      }
      if (error instanceof OrderCartNotFoundPortError) {
        throw error;
      }
      throw error;
    }
  }
}
