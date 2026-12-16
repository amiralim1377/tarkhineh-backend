import type { CartReadModel } from '../../read-models/cart.read-model.js';
import type { GuestCartTransferOutcome } from '../../types/guest-cart-transfer-outcome.type.js';

export interface MergeGuestCartCommandInput {
  readonly customerId: string;
  readonly guestId: string | null;
  readonly guestSessionId: string | null;
}

export interface MergeGuestCartResult {
  readonly outcome: Exclude<GuestCartTransferOutcome, 'NO_GUEST_CART'>;
  readonly cart: CartReadModel;
}

export class MergeGuestCartCommand {
  constructor(public readonly input: MergeGuestCartCommandInput) {}
}
