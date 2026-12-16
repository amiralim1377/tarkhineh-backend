import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { CartOwnerMismatchDomainError } from '../../../domain/errors/cart-owner-mismatch.error.js';
import { CartNotFoundError } from '../../errors/cart-not-found.error.js';
import {
  CART_REPOSITORY_PORT,
  type CartRepository,
} from '../../ports/cart.repository.port.js';
import { CartReadModelAssembler } from '../../services/cart-read-model.assembler.js';
import { GetCartByIdQuery } from './get-cart-by-id.query.js';
import type { CartReadModel } from '../../read-models/cart.read-model.js';

@QueryHandler(GetCartByIdQuery)
export class GetCartByIdHandler implements IQueryHandler<
  GetCartByIdQuery,
  CartReadModel
> {
  constructor(
    @Inject(CART_REPOSITORY_PORT)
    private readonly cartRepository: CartRepository,
    private readonly assembler: CartReadModelAssembler,
  ) {}

  async execute(query: GetCartByIdQuery): Promise<CartReadModel> {
    const { cartId, actor } = query.input;
    const cart = await this.cartRepository.findById(cartId);

    if (!cart) {
      throw new CartNotFoundError(cartId);
    }

    const isOwner =
      actor.type === 'CUSTOMER'
        ? cart.isOwnedByCustomer(actor.customerId)
        : cart.isOwnedByGuest(actor.guestId);

    if (!isOwner) {
      throw new CartOwnerMismatchDomainError();
    }

    return this.assembler.assemble(cart);
  }
}
