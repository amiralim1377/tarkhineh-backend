import type { ResolvedCartActor } from '../../types/cart-actor.types.js';

export interface ClearCartCommandInput {
  readonly actor: ResolvedCartActor;
}

export class ClearCartCommand {
  constructor(public readonly input: ClearCartCommandInput) {}
}
