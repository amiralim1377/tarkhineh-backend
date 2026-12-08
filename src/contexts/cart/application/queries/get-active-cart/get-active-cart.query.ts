import type { CartActor } from '../../services/cart-actor.types.js';

export interface GetActiveCartQueryInput {
  readonly actor: CartActor;
}

export class GetActiveCartQuery {
  constructor(public readonly input: GetActiveCartQueryInput) {}
}
