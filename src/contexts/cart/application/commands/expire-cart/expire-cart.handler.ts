import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  CLOCK,
  type Clock,
} from '../../../../../shared/application/ports/clock.port.js';
import {
  LOGGER_PORT,
  type LoggerPort,
} from '../../../../../shared/application/ports/logger.port.js';
import { CartStatus } from '../../../domain/enums/cart-status.enum.js';
import { CartNotFoundError } from '../../errors/cart-not-found.error.js';
import {
  CART_UNIT_OF_WORK_PORT,
  type CartUnitOfWork,
} from '../../ports/cart-unit-of-work.port.js';
import {
  CART_INACTIVITY_POLICY,
  type CartInactivityPolicy,
} from '../../ports/cart-inactivity.policy.js';
import { ExpireCartCommand } from './expire-cart.command.js';

@CommandHandler(ExpireCartCommand)
export class ExpireCartHandler implements ICommandHandler<
  ExpireCartCommand,
  void
> {
  constructor(
    @Inject(CART_UNIT_OF_WORK_PORT)
    private readonly unitOfWork: CartUnitOfWork,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(CART_INACTIVITY_POLICY)
    private readonly inactivityPolicy: CartInactivityPolicy,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: ExpireCartCommand): Promise<void> {
    const { cartId } = command.input;

    const now = this.clock.now();

    // Calculate the inactivity cutoff based on the configured TTL.
    const inactiveBefore = new Date(
      now.getTime() - this.inactivityPolicy.ttlSeconds * 1000,
    );

    const result = await this.unitOfWork.execute(
      async ({ cartRepository, guestCartSessionRepository }) => {
        // Find the cart by its identifier.
        const cart = await cartRepository.findById(cartId);

        if (!cart) {
          throw new CartNotFoundError(cartId);
        }

        // Skip carts that are no longer active.
        if (cart.status !== CartStatus.ACTIVE) {
          return {
            outcome: 'SKIPPED' as const,
            reason: 'CART_NOT_ACTIVE',
          };
        }

        // Skip carts that have become active again.
        if (cart.lastActivityAt >= inactiveBefore) {
          return {
            outcome: 'SKIPPED' as const,
            reason: 'RECENT_ACTIVITY',
          };
        }

        // Mark the inactive cart as expired.
        cart.markAsExpired();

        await cartRepository.update(cart);

        // Revoke all guest sessions associated with the expired cart.
        if (cart.owner.type === 'GUEST') {
          await guestCartSessionRepository.revokeByGuestId(
            cart.owner.guestId,
            'EXPIRED',
            now,
          );
        }

        return {
          outcome: 'EXPIRED' as const,
          ownerType: cart.owner.type,
          branchId: cart.branchId,
        };
      },
    );

    // Log the result after the transaction has completed.
    if (result.outcome === 'SKIPPED') {
      this.logger.info('Cart expiration skipped', {
        event: 'cart.expiration.skipped',
        context: 'cart',
        cartId,
        reason: result.reason,
      });

      return;
    }

    this.logger.info('Cart expired due to inactivity', {
      event: 'cart.expired',
      context: 'cart',
      cartId,
      ownerType: result.ownerType,
      branchId: result.branchId,
      expiredAt: now.toISOString(),
    });
  }
}
