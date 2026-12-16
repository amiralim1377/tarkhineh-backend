import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import {
  CLOCK,
  type Clock,
} from '../../../../../shared/application/ports/clock.port.js';
import {
  CART_REPOSITORY_PORT,
  type CartRepository,
} from '../../ports/cart.repository.port.js';
import {
  GUEST_CART_SESSION_REPOSITORY_PORT,
  type GuestCartSessionRepository,
} from '../../ports/guest-cart-session.repository.port.js';
import { CartReadModelAssembler } from '../../services/cart-read-model.assembler.js';
import { GetActiveCartQuery } from './get-active-cart.query.js';
import { toCartOwner } from '../../converters/cart-owner.converter.js';
import type { CartReadModel } from '../../read-models/cart.read-model.js';

@QueryHandler(GetActiveCartQuery)
export class GetActiveCartHandler implements IQueryHandler<
  GetActiveCartQuery,
  CartReadModel
> {
  constructor(
    @Inject(CART_REPOSITORY_PORT)
    private readonly cartRepository: CartRepository,
    @Inject(GUEST_CART_SESSION_REPOSITORY_PORT)
    private readonly guestCartSessionRepository: GuestCartSessionRepository,
    @Inject(CLOCK)
    private readonly clock: Clock,
    private readonly assembler: CartReadModelAssembler,
  ) {}

  async execute(query: GetActiveCartQuery): Promise<CartReadModel> {
    const { actor } = query.input;

    if (actor.type === 'NEW_GUEST') {
      return this.assembler.createEmpty('GUEST');
    }

    const cart = await this.cartRepository.findActiveByOwner(
      toCartOwner(actor),
    );

    if (actor.type === 'GUEST') {
      await this.guestCartSessionRepository.touchLastUsed(
        actor.sessionId,
        this.clock.now(),
      );
    }

    if (!cart) {
      return this.assembler.createEmpty(actor.type);
    }

    return this.assembler.assemble(cart);
  }
}
