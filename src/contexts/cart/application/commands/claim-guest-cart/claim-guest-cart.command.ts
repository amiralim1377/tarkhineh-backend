import type { CartReadModel } from '../../read-models/cart.read-model.js';
import type { GuestCartTransferOutcome } from '../../types/guest-cart-transfer-outcome.type.js';

export interface ClaimGuestCartCommandInput {
  readonly customerId: string;
  readonly guestId: string | null;
  readonly guestSessionId: string | null;
}

export interface ClaimGuestCartResult {
  readonly outcome: GuestCartTransferOutcome;
  readonly cart: CartReadModel;
}

export class ClaimGuestCartCommand {
  constructor(public readonly input: ClaimGuestCartCommandInput) {}
}
