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
import { Cart } from '../../../domain/entities/cart.js';
import { CartQuantity } from '../../../domain/value-objects/cart-quantity.vo.js';
import {
  CART_MENU_READ_PORT,
  type CartMenuReadPort,
} from '../../ports/cart-menu-read.port.js';
import {
  CART_UNIT_OF_WORK_PORT,
  type CartUnitOfWork,
} from '../../ports/cart-unit-of-work.port.js';
import { CartReadModelAssembler } from '../../services/cart-read-model.assembler.js';
import { GuestCartSessionAuthenticator } from '../../services/guest-cart-session-authenticator.service.js';
import {
  AddCartItemCommand,
  type AddCartItemResult,
} from './add-cart-item.command.js';
import { toCartOwner } from '../../converters/cart-owner.converter.js';
import { CartOwnerType } from '../../../domain/enums/cart-owner-type.enum.js';
import type { IssuedGuestCartSession } from '../../types/issued-guest-cart-session.type.js';

@CommandHandler(AddCartItemCommand)
export class AddCartItemHandler implements ICommandHandler<
  AddCartItemCommand,
  AddCartItemResult
> {
  constructor(
    @Inject(CART_UNIT_OF_WORK_PORT)
    private readonly unitOfWork: CartUnitOfWork,
    @Inject(CART_MENU_READ_PORT)
    private readonly menuReadPort: CartMenuReadPort,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
    private readonly assembler: CartReadModelAssembler,
    private readonly guestSessionAuthenticator: GuestCartSessionAuthenticator,
  ) {}

  async execute(command: AddCartItemCommand): Promise<AddCartItemResult> {
    const { actor, branchMenuItemId, quantity, branchId } = command.input;

    CartQuantity.create(quantity);

    const offering = await this.menuReadPort.findOfferingById(branchMenuItemId);
    const validatedOffering = this.assembler.assertOfferingCanBeOrdered(
      offering,
      branchMenuItemId,
      branchId,
    );

    const txResult = await this.unitOfWork.execute(
      async ({ cartRepository, guestCartSessionRepository }) => {
        if (actor.type === 'NEW_GUEST') {
          const preparedSession =
            this.guestSessionAuthenticator.prepareNewSession();

          await guestCartSessionRepository.create(preparedSession.recordInput);

          const cart = Cart.create({
            owner: {
              type: CartOwnerType.GUEST,
              guestId: preparedSession.guestId,
            },
          });

          cart.addItem({
            branchId: validatedOffering.branchId,
            branchMenuItemId: validatedOffering.branchMenuItemId,
            quantity,
          });

          await cartRepository.save(cart);

          return {
            cart,
            issuedGuestSession: preparedSession.issuedSession,
          };
        }

        const owner = toCartOwner(actor);
        const existingCart = await cartRepository.findActiveByOwner(owner);

        if (!existingCart) {
          const cart = Cart.create({ owner });
          cart.addItem({
            branchId: validatedOffering.branchId,
            branchMenuItemId: validatedOffering.branchMenuItemId,
            quantity,
          });

          await cartRepository.save(cart);

          if (actor.type === 'GUEST') {
            await guestCartSessionRepository.touchLastUsed(
              actor.sessionId,
              this.clock.now(),
            );
          }

          return { cart };
        }

        existingCart.addItem({
          branchId: validatedOffering.branchId,
          branchMenuItemId: validatedOffering.branchMenuItemId,
          quantity,
        });

        await cartRepository.update(existingCart);

        if (actor.type === 'GUEST') {
          await guestCartSessionRepository.touchLastUsed(
            actor.sessionId,
            this.clock.now(),
          );
        }

        return { cart: existingCart };
      },
    );

    const cartReadModel = await this.assembler.assemble(txResult.cart);

    this.logger.info('Item added to cart', {
      event: 'cart.item.added',
      context: 'cart',
      cartId: txResult.cart.id,
      ownerType: txResult.cart.owner.type,
      branchId: txResult.cart.branchId,
      branchMenuItemId: validatedOffering.branchMenuItemId,
    });

    const issuedGuestSession: IssuedGuestCartSession | undefined =
      txResult.issuedGuestSession;

    return {
      cart: cartReadModel,
      ...(issuedGuestSession ? { issuedGuestSession } : {}),
    };
  }
}
