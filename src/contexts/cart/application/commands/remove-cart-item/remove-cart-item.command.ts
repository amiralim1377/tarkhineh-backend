import type { CartActor } from '../../services/cart-actor.types.js';

export interface RemoveCartItemCommandInput {
  readonly actor: CartActor;
  readonly cartItemId: string;
}

export class RemoveCartItemCommand {
  constructor(public readonly input: RemoveCartItemCommandInput) {}
}
