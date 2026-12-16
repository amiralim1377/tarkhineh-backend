import { Inject, Injectable } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import {
  CLOCK,
  type Clock,
} from '../../../../shared/application/ports/clock.port.js';
import {
  LOGGER_PORT,
  type LoggerPort,
} from '../../../../shared/application/ports/logger.port.js';
import {
  CART_INACTIVITY_POLICY,
  type CartInactivityPolicy,
} from '../ports/cart-inactivity.policy.js';
import {
  CART_REPOSITORY_PORT,
  type CartRepository,
} from '../ports/cart.repository.port.js';
import { ExpireCartCommand } from '../commands/expire-cart/expire-cart.command.js';

const CART_EXPIRATION_BATCH_SIZE = 100;

@Injectable()
export class CartExpirationService {
  constructor(
    @Inject(CART_REPOSITORY_PORT)
    private readonly cartRepository: CartRepository,
    @Inject(CART_INACTIVITY_POLICY)
    private readonly inactivityPolicy: CartInactivityPolicy,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
    private readonly commandBus: CommandBus,
  ) {}

  async expireInactiveCarts(): Promise<void> {
    const now = this.clock.now();

    // Calculate the inactivity cutoff.
    const inactiveBefore = new Date(
      now.getTime() - this.inactivityPolicy.ttlSeconds * 1000,
    );

    // Find a batch of inactive active carts.
    const cartIds = await this.cartRepository.findInactiveActiveCarts(
      inactiveBefore,
      CART_EXPIRATION_BATCH_SIZE,
    );

    if (cartIds.length === 0) {
      this.logger.info('No inactive carts found for expiration', {
        event: 'cart.expiration.no_candidates',
        context: 'cart',
      });

      return;
    }

    // Dispatch an expiration command for each candidate cart.
    let processedCount = 0;

    for (const cartId of cartIds) {
      await this.commandBus.execute(new ExpireCartCommand({ cartId }));

      processedCount += 1;
    }

    this.logger.info('Inactive cart expiration batch processed', {
      event: 'cart.expiration.batch_processed',
      context: 'cart',
      candidateCount: cartIds.length,
      processedCount,
      inactiveBefore: inactiveBefore.toISOString(),
    });
  }
}
