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
import {
  CART_UNIT_OF_WORK_PORT,
  type CartUnitOfWork,
} from '../../ports/cart-unit-of-work.port.js';
import { CartReadModelAssembler } from '../../services/cart-read-model.assembler.js';
import {
  MergeGuestCartCommand,
  type MergeGuestCartResult,
} from './merge-guest-cart.command.js';
import { GuestCartTransferService } from '../../services/guest-cart-transfer.service.js';
import { GuestCartMergeTargetCartNotFoundError } from '../../errors/guest-cart-merge-target-cart-not-found.error.js';

@CommandHandler(MergeGuestCartCommand)
export class MergeGuestCartHandler implements ICommandHandler<
  MergeGuestCartCommand,
  MergeGuestCartResult
> {
  constructor(
    @Inject(CART_UNIT_OF_WORK_PORT)
    private readonly unitOfWork: CartUnitOfWork,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
    private readonly assembler: CartReadModelAssembler,
    private readonly guestCartTransferService: GuestCartTransferService,
  ) {}

  async execute(command: MergeGuestCartCommand): Promise<MergeGuestCartResult> {
    const { customerId, guestId, guestSessionId } = command.input;

    const txResult = await this.unitOfWork.execute(
      async ({ cartRepository, guestCartSessionRepository }) =>
        this.guestCartTransferService.transferGuestCartToCustomer({
          customerId,
          guestId,
          guestSessionId,
          cartRepository,
          guestCartSessionRepository,
          now: this.clock.now(),
          requireGuestCart: true,
        }),
    );

    if (!txResult.cart || txResult.outcome === 'NO_GUEST_CART') {
      throw new GuestCartMergeTargetCartNotFoundError();
    }

    const cartReadModel = await this.assembler.assemble(txResult.cart);

    this.logger.info('Guest cart merged', {
      event: 'cart.guest.merged',
      context: 'cart',
      customerId,
      outcome: txResult.outcome,
      cartId: cartReadModel.id,
    });

    return {
      outcome: txResult.outcome,
      cart: cartReadModel,
    };
  }
}
