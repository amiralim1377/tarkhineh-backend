import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { CartNotFoundError } from '../../errors/cart-not-found.error.js';
import {
  CART_UNIT_OF_WORK_PORT,
  type CartUnitOfWork,
} from '../../ports/cart-unit-of-work.port.js';
import { MarkCartAbandonedCommand } from './mark-cart-abandoned.command.js';
import { CartLifecyclePolicy } from '../../../domain/policies/cart-lifecycle.policy.js';
import {
  CLOCK,
  type Clock,
} from '../../../../../shared/application/ports/clock.port.js';

@CommandHandler(MarkCartAbandonedCommand)
export class MarkCartAbandonedHandler implements ICommandHandler<
  MarkCartAbandonedCommand,
  void
> {
  constructor(
    @Inject(CART_UNIT_OF_WORK_PORT)
    private readonly unitOfWork: CartUnitOfWork,
    @Inject(CartLifecyclePolicy)
    private readonly lifecyclePolicy: CartLifecyclePolicy,
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  async execute(command: MarkCartAbandonedCommand): Promise<void> {
    const { cartId } = command.input;
    const now = this.clock.now();

    await this.unitOfWork.execute(async ({ cartRepository }) => {
      const cart = await cartRepository.findById(cartId);

      if (!cart) {
        throw new CartNotFoundError(cartId);
      }

      if (!this.lifecyclePolicy.shouldBeAbandoned(cart, now)) {
        return;
      }

      cart.markAsAbandoned();
      await cartRepository.update(cart);
    });
  }
}
