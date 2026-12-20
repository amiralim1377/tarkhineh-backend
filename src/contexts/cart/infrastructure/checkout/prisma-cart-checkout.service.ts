import { Inject, Injectable } from '@nestjs/common';

import { PrismaTransactionContext } from '../../../../prisma/transaction/prisma-transaction-context.js';
import type { TransactionContext } from '../../../../shared/application/ports/transaction-runner.port.js';
import { CartConcurrencyConflictError } from '../../application/errors/cart-concurrency-conflict.error.js';
import {
  CART_REPOSITORY_PORT,
  type CartRepository,
} from '../../application/ports/cart.repository.port.js';
import {
  CartCheckoutConcurrencyConflictError,
  CartCheckoutInvalidStateError,
  CartCheckoutNotFoundError,
  CartCheckoutOwnerMismatchError,
  type CartCheckoutService,
  type CartCheckoutSnapshot,
  type FindCheckoutCartForCustomerInput,
  type MarkCartAsConvertedInput,
} from '../../contracts/cart-checkout.contract.js';
import type { Cart } from '../../domain/entities/cart.js';
import { CartOwnerType } from '../../domain/enums/cart-owner-type.enum.js';
import { CartCannotConvertEmptyDomainError } from '../../domain/errors/cart-cannot-convert-empty.error.js';
import { CartStatusTransitionNotAllowedDomainError } from '../../domain/errors/cart-status-transition-not-allowed.error.js';
import { PrismaCartRepository } from '../persistence/prisma-cart.repository.js';

@Injectable()
export class PrismaCartCheckoutService implements CartCheckoutService {
  constructor(
    @Inject(CART_REPOSITORY_PORT)
    private readonly cartRepository: CartRepository,
  ) {}

  async findCheckoutCartForCustomer(
    input: FindCheckoutCartForCustomerInput,
    transactionContext?: TransactionContext,
  ): Promise<CartCheckoutSnapshot | null> {
    const normalizedCustomerId = input.customerUserId.trim();
    const repo = this.resolveRepository(transactionContext);

    if (input.cartId !== undefined && input.cartId !== null) {
      const normalizedCartId = input.cartId.trim();
      if (!normalizedCartId) {
        return null;
      }

      const cart = await repo.findById(normalizedCartId);
      if (!cart) {
        return null;
      }

      if (
        cart.owner.type !== CartOwnerType.CUSTOMER ||
        cart.owner.customerId !== normalizedCustomerId
      ) {
        throw new CartCheckoutOwnerMismatchError(cart.id, normalizedCustomerId);
      }

      return this.toSnapshot(cart);
    }

    const activeCart = await repo.findActiveByOwner({
      type: CartOwnerType.CUSTOMER,
      customerId: normalizedCustomerId,
    });

    return activeCart ? this.toSnapshot(activeCart) : null;
  }

  async markCartAsConverted(
    input: MarkCartAsConvertedInput,
    transactionContext: TransactionContext,
  ): Promise<void> {
    if (!transactionContext) {
      throw new TypeError(
        'markCartAsConverted requires an active TransactionContext.',
      );
    }

    const repo = this.resolveRepository(transactionContext);
    const normalizedCustomerId = input.customerUserId.trim();

    const cart = await repo.findById(input.cartId);
    if (!cart) {
      throw new CartCheckoutNotFoundError(input.cartId);
    }

    if (
      cart.owner.type !== CartOwnerType.CUSTOMER ||
      cart.owner.customerId !== normalizedCustomerId
    ) {
      throw new CartCheckoutOwnerMismatchError(cart.id, normalizedCustomerId);
    }

    if (
      input.expectedVersion !== undefined &&
      cart.version !== input.expectedVersion
    ) {
      throw new CartCheckoutConcurrencyConflictError(cart.id);
    }

    try {
      cart.markAsConverted(input.orderId);
      await repo.update(cart);
    } catch (error) {
      if (error instanceof CartConcurrencyConflictError) {
        throw new CartCheckoutConcurrencyConflictError(cart.id);
      }
      if (
        error instanceof CartStatusTransitionNotAllowedDomainError ||
        error instanceof CartCannotConvertEmptyDomainError
      ) {
        throw new CartCheckoutInvalidStateError(
          cart.id,
          cart.status as CartCheckoutSnapshot['status'],
          error.message,
        );
      }
      throw error;
    }
  }

  private resolveRepository(
    transactionContext?: TransactionContext,
  ): CartRepository {
    if (!transactionContext) {
      return this.cartRepository;
    }

    if (!(transactionContext instanceof PrismaTransactionContext)) {
      throw new TypeError(
        'PrismaCartCheckoutService requires a PrismaTransactionContext.',
      );
    }

    return new PrismaCartRepository(transactionContext.getClient());
  }

  private toSnapshot(cart: Cart): CartCheckoutSnapshot {
    return {
      cartId: cart.id,
      customerUserId:
        cart.owner.type === CartOwnerType.CUSTOMER
          ? cart.owner.customerId
          : null,
      branchId: cart.branchId,
      status: cart.status as CartCheckoutSnapshot['status'],
      convertedToOrderId: cart.convertedToOrderId,
      version: cart.version,
      items: cart.items.map((item) => ({
        branchMenuItemId: item.branchMenuItemId,
        quantity: item.quantity,
      })),
    };
  }
}
