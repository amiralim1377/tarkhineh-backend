import type { CartReadModel } from '../../read-models/cart.read-model.js';

export type CartReplacementStrategy = 'KEEP_CUSTOMER' | 'USE_GUEST';

export type ReplaceCartOutcome = 'KEPT_CUSTOMER' | 'REPLACED_WITH_GUEST';

export interface ReplaceCartCommandInput {
  readonly customerId: string;
  readonly guestId: string | null;
  readonly guestSessionId: string | null;
  readonly strategy: CartReplacementStrategy;
}

export interface ReplaceCartResult {
  readonly outcome: ReplaceCartOutcome;
  readonly cart: CartReadModel;
}

export class ReplaceCartCommand {
  constructor(public readonly input: ReplaceCartCommandInput) {}
}
