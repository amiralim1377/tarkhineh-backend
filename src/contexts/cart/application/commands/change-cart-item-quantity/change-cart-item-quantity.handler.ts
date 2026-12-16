import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  CLOCK,
  type Clock,
} from '../../../../../shared/application/ports/clock.port.js';
import { CartItemNotFoundDomainError } from '../../../domain/errors/cart-item-not-found.error.js';
import { CartQuantity } from '../../../domain/value-objects/cart-quantity.vo.js';
import { CartNotFoundError } from '../../errors/cart-not-found.error.js';
import { GuestCartSessionInvalidError } from '../../errors/guest-cart-session-invalid.error.js';
import {
  CART_MENU_READ_PORT,
  type CartMenuReadPort,
} from '../../ports/cart-menu-read.port.js';
import {
  CART_UNIT_OF_WORK_PORT,
  type CartUnitOfWork,
} from '../../ports/cart-unit-of-work.port.js';
import { CartReadModelAssembler } from '../../services/cart-read-model.assembler.js';
import { ChangeCartItemQuantityCommand } from './change-cart-item-quantity.command.js';
import { toCartOwner } from '../../converters/cart-owner.converter.js';
import type { CartReadModel } from '../../read-models/cart.read-model.js';

@CommandHandler(ChangeCartItemQuantityCommand)
export class ChangeCartItemQuantityHandler implements ICommandHandler<
  ChangeCartItemQuantityCommand,
  CartReadModel
> {
  constructor(
    @Inject(CART_UNIT_OF_WORK_PORT)
    private readonly unitOfWork: CartUnitOfWork,
    @Inject(CART_MENU_READ_PORT)
    private readonly menuReadPort: CartMenuReadPort,
    @Inject(CLOCK)
    private readonly clock: Clock,
    private readonly assembler: CartReadModelAssembler,
  ) {}

  async execute(
    command: ChangeCartItemQuantityCommand,
  ): Promise<CartReadModel> {
    const { actor, cartItemId, quantity } = command.input;

    if (actor.type === 'NEW_GUEST') {
      throw new GuestCartSessionInvalidError();
    }

    CartQuantity.create(quantity);

    const updatedCart = await this.unitOfWork.execute(
      async ({ cartRepository, guestCartSessionRepository }) => {
        const cart = await cartRepository.findActiveByOwner(toCartOwner(actor));

        if (!cart) {
          throw new CartNotFoundError(actor.type);
        }

        const existingItem = cart.items.find((item) => item.id === cartItemId);

        if (!existingItem) {
          throw new CartItemNotFoundDomainError(cartItemId);
        }

        if (quantity > existingItem.quantity) {
          const offering = await this.menuReadPort.findOfferingById(
            existingItem.branchMenuItemId,
          );
          this.assembler.assertOfferingCanBeOrdered(
            offering,
            existingItem.branchMenuItemId,
          );
        }

        cart.changeItemQuantity(cartItemId, quantity);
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
