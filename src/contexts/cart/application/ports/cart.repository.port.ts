import type { Cart } from '../../domain/entities/cart.js';
import type { CartOwner } from '../../domain/types/cart-owner.type.js';

export const CART_REPOSITORY_PORT = Symbol('CART_REPOSITORY_PORT');
export interface CartRepository {
  findById(cartId: string): Promise<Cart | null>;

  findActiveByOwner(owner: CartOwner): Promise<Cart | null>;

  save(cart: Cart): Promise<void>;

  update(cart: Cart): Promise<void>;

  findCartsEligibleForAbandonment(
    abandonmentBefore: Date,
    expirationBefore: Date,
    limit: number,
  ): Promise<string[]>;

  findCartsEligibleForExpiration(
    expirationBefore: Date,
    limit: number,
  ): Promise<string[]>;
}
