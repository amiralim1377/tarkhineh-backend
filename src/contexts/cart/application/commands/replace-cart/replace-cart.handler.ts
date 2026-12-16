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
import { CartNotFoundError } from '../../errors/cart-not-found.error.js';
import { GuestCartNotFoundError } from '../../errors/guest-cart-not-found.error.js';
import {
  CART_UNIT_OF_WORK_PORT,
  type CartUnitOfWork,
} from '../../ports/cart-unit-of-work.port.js';
import { CartReadModelAssembler } from '../../services/cart-read-model.assembler.js';
import {
  ReplaceCartCommand,
  type ReplaceCartOutcome,
  type ReplaceCartResult,
} from './replace-cart.command.js';
import { CartOwnerType } from '../../../domain/enums/cart-owner-type.enum.js';

@CommandHandler(ReplaceCartCommand)
export class ReplaceCartHandler implements ICommandHandler<
  ReplaceCartCommand,
  ReplaceCartResult
> {
  constructor(
    @Inject(CART_UNIT_OF_WORK_PORT)
    private readonly unitOfWork: CartUnitOfWork,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
    private readonly assembler: CartReadModelAssembler,
  ) {}

  async execute(command: ReplaceCartCommand): Promise<ReplaceCartResult> {
    const { customerId, guestId, guestSessionId, strategy } = command.input;

    if (!guestId || !guestSessionId) {
      throw new GuestCartNotFoundError();
    }

    const txResult = await this.unitOfWork.execute(
      async ({ cartRepository, guestCartSessionRepository }) => {
        const [customerCart, guestCart] = await Promise.all([
          cartRepository.findActiveByOwner({
            type: CartOwnerType.CUSTOMER,
            customerId,
          }),
          cartRepository.findActiveByOwner({
            type: CartOwnerType.GUEST,
            guestId,
          }),
        ]);

        if (!guestCart) {
          throw new GuestCartNotFoundError();
        }

        const now = this.clock.now();

        if (strategy === 'KEEP_CUSTOMER') {
          if (!customerCart) {
            throw new CartNotFoundError('CUSTOMER');
          }

          guestCart.markAsReplaced(customerCart.id);
          await cartRepository.update(guestCart);
          await guestCartSessionRepository.revoke(
            guestSessionId,
            'REPLACED',
            now,
          );

          return {
            outcome: 'KEPT_CUSTOMER' as ReplaceCartOutcome,
            cart: customerCart,
          };
        }

        if (customerCart) {
          // Persist REPLACED before claiming the guest cart so the partial
          // unique active-cart constraint for this customer remains satisfied.
          customerCart.markAsReplaced(guestCart.id);
          await cartRepository.update(customerCart);
        }

        guestCart.claimByCustomer(customerId);
        await cartRepository.update(guestCart);
        await guestCartSessionRepository.revoke(
          guestSessionId,
          'REPLACED',
          now,
        );

        return {
          outcome: 'REPLACED_WITH_GUEST' as ReplaceCartOutcome,
          cart: guestCart,
        };
      },
    );

    const cartReadModel = await this.assembler.assemble(txResult.cart);

    this.logger.info('Cart replacement resolved', {
      event: 'cart.replaced',
      context: 'cart',
      customerId,
      strategy,
      outcome: txResult.outcome,
      cartId: cartReadModel.id,
    });

    return {
      outcome: txResult.outcome,
      cart: cartReadModel,
    };
  }
}
