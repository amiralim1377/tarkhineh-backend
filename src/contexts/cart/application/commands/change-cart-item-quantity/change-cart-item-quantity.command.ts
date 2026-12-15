import type { CartActor } from '../../types/cart-actor.types.js';

export interface ChangeCartItemQuantityCommandInput {
  readonly actor: CartActor;
  readonly cartItemId: string;
  readonly quantity: number;
}

export class ChangeCartItemQuantityCommand {
  constructor(public readonly input: ChangeCartItemQuantityCommandInput) {}
}
