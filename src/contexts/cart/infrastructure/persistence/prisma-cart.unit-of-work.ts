import { Inject, Injectable } from '@nestjs/common';
import {
  TRANSACTION_RUNNER,
  type TransactionContext,
  type TransactionRunner,
} from '../../../../shared/application/ports/transaction-runner.port.js';
import { PrismaTransactionContext } from '../../../../prisma/transaction/prisma-transaction-context.js';
import { ActiveCartAlreadyExistsError } from '../../application/errors/active-cart-already-exists.error.js';
import { CartConcurrencyConflictError } from '../../application/errors/cart-concurrency-conflict.error.js';
import type {
  CartUnitOfWork,
  CartUnitOfWorkContext,
} from '../../application/ports/cart-unit-of-work.port.js';
import { PrismaCartRepository } from './prisma-cart.repository.js';
import { PrismaGuestCartSessionRepository } from './prisma-guest-cart-session.repository.js';

const MAX_TRANSACTION_ATTEMPTS = 3;

@Injectable()
export class PrismaCartUnitOfWork implements CartUnitOfWork {
  constructor(
    @Inject(TRANSACTION_RUNNER)
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async execute<T>(
    operation: (context: CartUnitOfWorkContext) => Promise<T>,
  ): Promise<T> {
    return this.transactionRunner.execute(
      async (transactionContext) => {
        const prismaTransactionContext =
          this.getPrismaTransactionContext(transactionContext);

        const client = prismaTransactionContext.getClient();

        const context: CartUnitOfWorkContext = {
          cartRepository: new PrismaCartRepository(client),
          guestCartSessionRepository: new PrismaGuestCartSessionRepository(
            client,
          ),
        };

        return operation(context);
      },
      {
        retry: {
          maxAttempts: MAX_TRANSACTION_ATTEMPTS,
          shouldRetry: (error) =>
            error instanceof CartConcurrencyConflictError ||
            error instanceof ActiveCartAlreadyExistsError,
        },
      },
    );
  }

  private getPrismaTransactionContext(
    context: TransactionContext,
  ): PrismaTransactionContext {
    if (!(context instanceof PrismaTransactionContext)) {
      throw new TypeError(
        'PrismaCartUnitOfWork requires a PrismaTransactionContext.',
      );
    }

    return context;
  }
}
