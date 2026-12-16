import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  CLOCK,
  type Clock,
} from '../../../../../shared/application/ports/clock.port.js';
import {
  CART_UNIT_OF_WORK_PORT,
  type CartUnitOfWork,
} from '../../ports/cart-unit-of-work.port.js';
import { CartReadModelAssembler } from '../../services/cart-read-model.assembler.js';
import { ClearCartCommand } from './clear-cart.command.js';
import { toCartOwner } from '../../converters/cart-owner.converter.js';
import { GuestCartSessionInvalidError } from '../../errors/guest-cart-session-invalid.error.js';
import type { CartReadModel } from '../../read-models/cart.read-model.js';

@CommandHandler(ClearCartCommand)
export class ClearCartHandler implements ICommandHandler<
  ClearCartCommand,
  CartReadModel
> {
  constructor(
    @Inject(CART_UNIT_OF_WORK_PORT)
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

        if (cart && !cart.isEmpty()) {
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
