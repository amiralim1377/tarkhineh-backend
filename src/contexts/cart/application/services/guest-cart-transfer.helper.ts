import { Cart } from '../../domain/entities/cart.js';
import { CartQuantity } from '../../domain/value-objects/cart-quantity.vo.js';
import { CartBranchConflictResolutionRequiredError } from '../errors/cart-branch-conflict-resolution-required.error.js';
import { GuestCartNotFoundError } from '../errors/guest-cart-not-found.error.js';
import type { CartRepository } from '../ports/cart.repository.port.js';
import type { GuestCartSessionRepository } from '../ports/guest-cart-session.repository.port.js';
import { CartOwnerType } from '../../domain/enums/cart-owner-type.enum.js';
import type { GuestCartTransferOutcome } from '../types/guest-cart-transfer-outcome.type.js';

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
    type: CartOwnerType.CUSTOMER,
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
    type: CartOwnerType.GUEST,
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
    // Pre-validate quantity additions before mutating either cart.
    for (const sourceItem of guestCart.items) {
      const targetItem = customerCart.items.find(
        (item) => item.branchMenuItemId === sourceItem.branchMenuItemId,
      );

      if (targetItem) {
        CartQuantity.create(targetItem.quantity).add(
          CartQuantity.create(sourceItem.quantity),
        );
      }
    }

    // Transfer guest cart items into the customer cart.
    for (const sourceItem of guestCart.items) {
      customerCart.addItem({
        branchId: guestCart.branchId!,
        branchMenuItemId: sourceItem.branchMenuItemId,
        quantity: sourceItem.quantity,
      });
    }

    // Transition the source cart to MERGED.
    guestCart.markAsMerged(customerCart.id);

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
    customerItemCount: customerCart.lineCount,
    guestItemCount: guestCart.lineCount,
  });
}
