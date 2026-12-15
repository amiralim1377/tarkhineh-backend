import { CartOwnerType } from '../../domain/enums/cart-owner-type.enum.js';
import type { CartOwner } from '../../domain/types/cart-owner.type.js';
import type { ResolvedCartActor } from '../types/cart-actor.types.js';

export function toCartOwner(actor: ResolvedCartActor): CartOwner {
  if (actor.type === 'CUSTOMER') {
    return {
      type: CartOwnerType.CUSTOMER,
      customerId: actor.customerId,
    };
  }

  return {
    type: CartOwnerType.GUEST,
    guestId: actor.guestId,
  };
}
