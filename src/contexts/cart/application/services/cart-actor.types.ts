import type { CartOwner } from '../../domain/types/cart-owner.type.js';

export type ResolvedCartActor =
  | {
      readonly type: 'CUSTOMER';
      readonly customerId: string;
    }
  | {
      readonly type: 'GUEST';
      readonly guestId: string;
      readonly sessionId: string;
    };

export type CartActor =
  | ResolvedCartActor
  | {
      readonly type: 'NEW_GUEST';
    };

export function toCartOwner(actor: ResolvedCartActor): CartOwner {
  if (actor.type === 'CUSTOMER') {
    return {
      type: 'CUSTOMER',
      customerId: actor.customerId,
    };
  }

  return {
    type: 'GUEST',
    guestId: actor.guestId,
  };
}
