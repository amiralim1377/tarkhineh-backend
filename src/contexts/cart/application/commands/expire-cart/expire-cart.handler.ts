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
import { CartLifecyclePolicy } from '../../../domain/policies/cart-lifecycle.policy.js';
import { CartNotFoundError } from '../../errors/cart-not-found.error.js';
import {
  CART_UNIT_OF_WORK_PORT,
  type CartUnitOfWork,
} from '../../ports/cart-unit-of-work.port.js';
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
    @Inject(CartLifecyclePolicy)
    private readonly lifecyclePolicy: CartLifecyclePolicy,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(command: ExpireCartCommand): Promise<void> {
    const { cartId } = command.input;
    const now = this.clock.now();

    const result = await this.unitOfWork.execute(
      async ({ cartRepository, guestCartSessionRepository }) => {
        const cart = await cartRepository.findById(cartId);

        if (!cart) {
          throw new CartNotFoundError(cartId);
        }

        if (!this.lifecyclePolicy.shouldBeExpired(cart, now)) {
          return {
            outcome: 'SKIPPED' as const,
            reason: 'NOT_ELIGIBLE_FOR_EXPIRATION',
          };
        }

        const owner = cart.owner;
        const branchId = cart.branchId;

        cart.markAsExpired();

        await cartRepository.update(cart);

        if (owner.type === 'GUEST') {
          await guestCartSessionRepository.revokeByGuestId(
            owner.guestId,
            'EXPIRED',
            now,
          );
        }

        return {
          outcome: 'EXPIRED' as const,
          ownerType: owner.type,
          branchId,
        };
      },
    );

    if (result.outcome === 'SKIPPED') {
      this.logger.info('Cart expiration skipped.', {
        event: 'cart.expiration.skipped',
        context: 'cart',
        cartId,
        reason: result.reason,
      });

      return;
    }

    this.logger.info('Cart expired due to inactivity.', {
      event: 'cart.expired',
      context: 'cart',
      cartId,
      ownerType: result.ownerType,
      branchId: result.branchId,
      expiredAt: now.toISOString(),
    });
  }
}
