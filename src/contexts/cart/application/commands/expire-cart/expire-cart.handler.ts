import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  CLOCK,
  type Clock,
} from '../../../../../shared/application/ports/clock.port.js';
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
  ) {}

  async execute(command: ExpireCartCommand): Promise<void> {
    const { cartId } = command.input;

    await this.unitOfWork.execute(
      async ({ cartRepository, guestCartSessionRepository }) => {
        const cart = await cartRepository.findById(cartId);

        if (!cart) {
          throw new CartNotFoundError(cartId);
        }

        cart.markAsExpired();
        await cartRepository.update(cart);

        if (cart.owner.type === 'GUEST') {
          await guestCartSessionRepository.revokeByGuestId(
            cart.owner.guestId,
            'EXPIRED',
            this.clock.now(),
          );
        }
      },
    );
  }
}
