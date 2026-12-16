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
import { CartLifecyclePolicy } from '../../domain/policies/cart-lifecycle.policy.js';
import { ExpireCartCommand } from '../commands/expire-cart/expire-cart.command.js';
import { MarkCartAbandonedCommand } from '../commands/mark-cart-abandoned/mark-cart-abandoned.command.js';
import {
  CART_REPOSITORY_PORT,
  type CartRepository,
} from '../ports/cart.repository.port.js';

const CART_LIFECYCLE_BATCH_SIZE = 100;

@Injectable()
export class CartLifecycleService {
  constructor(
    @Inject(CART_REPOSITORY_PORT)
    private readonly cartRepository: CartRepository,
    @Inject(CartLifecyclePolicy)
    private readonly lifecyclePolicy: CartLifecyclePolicy,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
    private readonly commandBus: CommandBus,
  ) {}

  async processLifecycleTransitions(): Promise<void> {
    const now = this.clock.now();

    const abandonmentBefore = this.lifecyclePolicy.getAbandonmentCutoff(now);

    const expirationBefore = this.lifecyclePolicy.getExpirationCutoff(now);

    // Expire eligible carts first.
    const expiredCount = await this.expireEligibleCarts(expirationBefore);

    // Then mark eligible carts as abandoned.
    const abandonedCount = await this.abandonEligibleCarts(
      abandonmentBefore,
      expirationBefore,
    );

    this.logger.info('Cart lifecycle batch processed.', {
      event: 'cart.lifecycle.batch_processed',
      context: 'cart',
      expiredCount,
      abandonedCount,
      abandonmentBefore: abandonmentBefore.toISOString(),
      expirationBefore: expirationBefore.toISOString(),
      batchSize: CART_LIFECYCLE_BATCH_SIZE,
    });
  }

  private async expireEligibleCarts(expirationBefore: Date): Promise<number> {
    const cartIds = await this.cartRepository.findCartsEligibleForExpiration(
      expirationBefore,
      CART_LIFECYCLE_BATCH_SIZE,
    );

    for (const cartId of cartIds) {
      await this.commandBus.execute(new ExpireCartCommand({ cartId }));
    }

    return cartIds.length;
  }

  private async abandonEligibleCarts(
    abandonmentBefore: Date,
    expirationBefore: Date,
  ): Promise<number> {
    const cartIds = await this.cartRepository.findCartsEligibleForAbandonment(
      abandonmentBefore,
      expirationBefore,
      CART_LIFECYCLE_BATCH_SIZE,
    );

    for (const cartId of cartIds) {
      await this.commandBus.execute(new MarkCartAbandonedCommand({ cartId }));
    }

    return cartIds.length;
  }
}
