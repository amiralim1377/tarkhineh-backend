import type { ResolvedCartActor } from '../../types/cart-actor.types.js';

export interface GetCartByIdQueryInput {
  readonly cartId: string;
  readonly actor: ResolvedCartActor;
}

export class GetCartByIdQuery {
  constructor(public readonly input: GetCartByIdQueryInput) {}
}
