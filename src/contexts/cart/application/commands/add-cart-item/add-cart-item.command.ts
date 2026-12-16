import { CartReadModel } from '../../read-models/cart.read-model.js';
import type { CartActor } from '../../types/cart-actor.types.js';
import { IssuedGuestCartSession } from '../../types/issued-guest-cart-session.type.js';

export interface AddCartItemCommandInput {
  readonly actor: CartActor;
  readonly branchMenuItemId: string;
  readonly quantity: number;
  readonly branchId?: string;
}

export interface AddCartItemResult {
  readonly cart: CartReadModel;
  readonly issuedGuestSession?: IssuedGuestCartSession;
}

export class AddCartItemCommand {
  constructor(public readonly input: AddCartItemCommandInput) {}
}
