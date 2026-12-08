import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  CLOCK,
  type Clock,
} from '../../../../../shared/application/ports/clock.port.js';
import { GuestCartSessionInvalidError } from '../../errors/guest-cart-session-invalid.error.js';
import {
  CART_UNIT_OF_WORK,
  type CartUnitOfWork,
} from '../../ports/cart-unit-of-work.port.js';
import type { CartReadModel } from '../../queries/cart.read-model.js';
import { toCartOwner } from '../../services/cart-actor.types.js';
import { CartReadModelAssembler } from '../../services/cart-read-model.assembler.js';
import { ClearCartCommand } from './clear-cart.command.js';

@CommandHandler(ClearCartCommand)
export class ClearCartHandler
  implements ICommandHandler<ClearCartCommand, CartReadModel>
{
  constructor(
    @Inject(CART_UNIT_OF_WORK)
    private readonly unitOfWork: CartUnitOfWork,
    @Inject(CLOCK)
    private readonly clock: Clock,
    private readonly assembler: CartReadModelAssembler,
  ) {}

  async execute(command: ClearCartCommand): Promise<CartReadModel> {
    const { actor } = command.input;

    if (actor.type === 'NEW_GUEST') {
      throw new GuestCartSessionInvalidError();
    }

    const clearedCart = await this.unitOfWork.execute(
      async ({ cartRepository, guestCartSessionRepository }) => {
        const cart = await cartRepository.findActiveByOwner(toCartOwner(actor));

        if (!cart) {
          if (actor.type === 'GUEST') {
            await guestCartSessionRepository.touchLastUsed(
              actor.sessionId,
              this.clock.now(),
            );
          }

          return null;
        }

        if (!cart.isEmpty()) {
          cart.clear();
          await cartRepository.update(cart);
        }

        if (actor.type === 'GUEST') {
          await guestCartSessionRepository.touchLastUsed(
            actor.sessionId,
            this.clock.now(),
          );
        }

        return cart;
      },
    );

    if (!clearedCart) {
      return this.assembler.createEmpty(actor.type);
    }

    return this.assembler.assemble(clearedCart);
  }
}
