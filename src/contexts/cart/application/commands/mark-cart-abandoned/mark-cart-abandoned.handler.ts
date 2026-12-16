import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { CartNotFoundError } from '../../errors/cart-not-found.error.js';
import {
  CART_UNIT_OF_WORK_PORT,
  type CartUnitOfWork,
} from '../../ports/cart-unit-of-work.port.js';
import { MarkCartAbandonedCommand } from './mark-cart-abandoned.command.js';

@CommandHandler(MarkCartAbandonedCommand)
export class MarkCartAbandonedHandler implements ICommandHandler<
  MarkCartAbandonedCommand,
  void
> {
  constructor(
    @Inject(CART_UNIT_OF_WORK_PORT)
    private readonly unitOfWork: CartUnitOfWork,
  ) {}

  async execute(command: MarkCartAbandonedCommand): Promise<void> {
    const { cartId } = command.input;

    await this.unitOfWork.execute(async ({ cartRepository }) => {
      const cart = await cartRepository.findById(cartId);

      if (!cart) {
        throw new CartNotFoundError(cartId);
      }

      cart.markAsAbandoned();
      await cartRepository.update(cart);
    });
  }
}
