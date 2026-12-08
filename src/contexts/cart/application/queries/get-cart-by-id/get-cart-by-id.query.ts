import type { ResolvedCartActor } from '../../services/cart-actor.types.js';

export interface GetCartByIdQueryInput {
  readonly cartId: string;
  readonly actor: ResolvedCartActor;
}

export class GetCartByIdQuery {
  constructor(public readonly input: GetCartByIdQueryInput) {}
}
