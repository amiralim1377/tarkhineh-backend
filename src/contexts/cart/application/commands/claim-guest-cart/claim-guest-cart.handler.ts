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
  ClaimGuestCartCommand,
  type ClaimGuestCartResult,
} from './claim-guest-cart.command.js';
import { GuestCartTransferService } from '../../services/guest-cart-transfer.service.js';

@CommandHandler(ClaimGuestCartCommand)
export class ClaimGuestCartHandler implements ICommandHandler<
  ClaimGuestCartCommand,
  ClaimGuestCartResult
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

  async execute(command: ClaimGuestCartCommand): Promise<ClaimGuestCartResult> {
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
          requireGuestCart: false,
        }),
    );

    const cartReadModel = txResult.cart
      ? await this.assembler.assemble(txResult.cart)
      : this.assembler.createEmpty('CUSTOMER');

    this.logger.info('Guest cart claim evaluated', {
      event: 'cart.guest.claimed',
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
