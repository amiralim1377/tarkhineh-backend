import { Cart } from '../../domain/entities/cart.js';
import { CartBranchConflictResolutionRequiredError } from '../errors/cart-branch-conflict-resolution-required.error.js';
import { GuestCartNotFoundError } from '../errors/guest-cart-not-found.error.js';
import type { CartRepository } from '../ports/cart.repository.js';
import type { GuestCartSessionRepository } from '../ports/guest-cart-session.repository.js';

export type GuestCartTransferOutcome = 'CLAIMED' | 'MERGED' | 'NO_GUEST_CART';

export interface TransferGuestCartInput {
  readonly customerId: string;
  readonly guestId: string | null;
  readonly guestSessionId: string | null;
  readonly cartRepository: CartRepository;
  readonly guestCartSessionRepository: GuestCartSessionRepository;
  readonly now: Date;
  readonly requireGuestCart: boolean;
}

export interface TransferGuestCartResult {
  readonly outcome: GuestCartTransferOutcome;
  readonly cart: Cart | null;
}

export async function transferGuestCartToCustomer(
  input: TransferGuestCartInput,
): Promise<TransferGuestCartResult> {
  const {
    customerId,
    guestId,
    guestSessionId,
    cartRepository,
    guestCartSessionRepository,
    now,
    requireGuestCart,
  } = input;

  const customerCart = await cartRepository.findActiveByOwner({
    type: 'CUSTOMER',
    customerId,
  });

  if (!guestId || !guestSessionId) {
    if (requireGuestCart) {
      throw new GuestCartNotFoundError();
    }

    return {
      outcome: 'NO_GUEST_CART',
      cart: customerCart,
    };
  }

  const guestCart = await cartRepository.findActiveByOwner({
    type: 'GUEST',
    guestId,
  });

  if (!guestCart) {
    if (requireGuestCart) {
      throw new GuestCartNotFoundError();
    }

    await guestCartSessionRepository.revoke(guestSessionId, 'CLAIMED', now);

    return {
      outcome: 'NO_GUEST_CART',
      cart: customerCart,
    };
  }

  if (!customerCart) {
    guestCart.claimByCustomer(customerId);
    await cartRepository.update(guestCart);
    await guestCartSessionRepository.revoke(guestSessionId, 'CLAIMED', now);

    return {
      outcome: 'CLAIMED',
      cart: guestCart,
    };
  }

  if (
    guestCart.isEmpty() ||
    customerCart.isEmpty() ||
    customerCart.branchId === guestCart.branchId
  ) {
    customerCart.mergeFrom(guestCart);
    await cartRepository.update(customerCart);
    await cartRepository.update(guestCart);
    await guestCartSessionRepository.revoke(guestSessionId, 'MERGED', now);

    return {
      outcome: 'MERGED',
      cart: customerCart,
    };
  }

  throw new CartBranchConflictResolutionRequiredError({
    customerBranchId: customerCart.branchId!,
    guestBranchId: guestCart.branchId!,
    customerItemCount: customerCart.itemCount,
    guestItemCount: guestCart.itemCount,
  });
}
