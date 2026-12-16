import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  CLOCK,
  type Clock,
} from '../../../../../shared/application/ports/clock.port.js';
import { CartNotFoundError } from '../../errors/cart-not-found.error.js';
import { GuestCartSessionInvalidError } from '../../errors/guest-cart-session-invalid.error.js';
import {
  CART_UNIT_OF_WORK_PORT,
  type CartUnitOfWork,
} from '../../ports/cart-unit-of-work.port.js';
import { CartReadModelAssembler } from '../../services/cart-read-model.assembler.js';
import { RemoveCartItemCommand } from './remove-cart-item.command.js';
import { toCartOwner } from '../../converters/cart-owner.converter.js';
import type { CartReadModel } from '../../read-models/cart.read-model.js';

@CommandHandler(RemoveCartItemCommand)
export class RemoveCartItemHandler implements ICommandHandler<
  RemoveCartItemCommand,
  CartReadModel
> {
  constructor(
    @Inject(CART_UNIT_OF_WORK_PORT)
    private readonly unitOfWork: CartUnitOfWork,
    @Inject(CLOCK)
    private readonly clock: Clock,
    private readonly assembler: CartReadModelAssembler,
  ) {}

  async execute(command: RemoveCartItemCommand): Promise<CartReadModel> {
    const { actor, cartItemId } = command.input;

    if (actor.type === 'NEW_GUEST') {
      throw new GuestCartSessionInvalidError();
    }

    const updatedCart = await this.unitOfWork.execute(
      async ({ cartRepository, guestCartSessionRepository }) => {
        const cart = await cartRepository.findActiveByOwner(toCartOwner(actor));

        if (!cart) {
          throw new CartNotFoundError(actor.type);
        }

        cart.removeItem(cartItemId);
        await cartRepository.update(cart);

        if (actor.type === 'GUEST') {
          await guestCartSessionRepository.touchLastUsed(
            actor.sessionId,
            this.clock.now(),
          );
        }

        return cart;
      },
    );

    return this.assembler.assemble(updatedCart);
  }
}
