import type { CartActor } from '../../types/cart-actor.types.js';

export interface ClearCartCommandInput {
  readonly actor: CartActor;
}

export class ClearCartCommand {
  constructor(public readonly input: ClearCartCommandInput) {}
}
