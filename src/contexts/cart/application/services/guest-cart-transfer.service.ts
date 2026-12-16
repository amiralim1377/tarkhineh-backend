import { Injectable } from '@nestjs/common';
import { Cart } from '../../domain/entities/cart.js';
import { CartQuantity } from '../../domain/value-objects/cart-quantity.vo.js';
import { CartOwnerType } from '../../domain/enums/cart-owner-type.enum.js';
import { CartStatus } from '../../domain/enums/cart-status.enum.js';
import { CartBranchConflictResolutionRequiredError } from '../errors/cart-branch-conflict-resolution-required.error.js';
import { GuestCartNotFoundError } from '../errors/guest-cart-not-found.error.js';
import type { CartRepository } from '../ports/cart.repository.port.js';
import type { GuestCartSessionRepository } from '../ports/guest-cart-session.repository.port.js';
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

@Injectable()
export class GuestCartTransferService {
  async transferGuestCartToCustomer(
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

    // Find the customer's active cart.
    const customerCart = await cartRepository.findActiveByOwner({
      type: CartOwnerType.CUSTOMER,
      customerId,
    });

    // Handle requests without valid guest identifiers.
    if (!guestId || !guestSessionId) {
      if (requireGuestCart) {
        throw new GuestCartNotFoundError();
      }

      return this.createNoGuestCartResult(customerCart);
    }

    // Find the guest's active cart.
    const guestCart = await cartRepository.findActiveByOwner({
      type: CartOwnerType.GUEST,
      guestId,
    });

    // Handle a guest session without an active cart.
    if (!guestCart) {
      if (requireGuestCart) {
        throw new GuestCartNotFoundError();
      }

      await guestCartSessionRepository.revoke(guestSessionId, 'CLAIMED', now);

      return this.createNoGuestCartResult(customerCart);
    }

    // Claim the guest cart when the customer has no active cart.
    // In this case, a new cart is not created; the same guest cart belongs to the customer.
    if (!customerCart) {
      guestCart.claimByCustomer(customerId);

      await cartRepository.update(guestCart);

      await guestCartSessionRepository.revoke(guestSessionId, 'CLAIMED', now);

      return {
        outcome: 'CLAIMED',
        cart: guestCart,
      };
    }

    // Ensure both carts can be merged.
    this.assertCartBranchesCompatible(customerCart, guestCart);

    // Validate quantities before mutating either cart.
    this.validateMergeQuantities(customerCart, guestCart);

    // Transfer guest cart items into the customer cart.
    for (const guestItem of guestCart.items) {
      customerCart.addItem({
        branchId: guestCart.branchId!,
        branchMenuItemId: guestItem.branchMenuItemId,
        quantity: guestItem.quantity,
      });
    }

    // Mark the guest cart as merged.
    guestCart.markAsMerged(customerCart.id);

    // Persist both carts and revoke the guest session.
    await cartRepository.update(customerCart);
    await cartRepository.update(guestCart);

    await guestCartSessionRepository.revoke(guestSessionId, 'MERGED', now);

    return {
      outcome: 'MERGED',
      cart: customerCart,
    };
  }
  // Creating a standard result when the guest cart does not exist
  private createNoGuestCartResult(
    customerCart: Cart | null,
  ): TransferGuestCartResult {
    return {
      outcome: 'NO_GUEST_CART',
      cart: customerCart,
    };
  }

  // Checking the compatibility of branches
  private assertCartBranchesCompatible(
    customerCart: Cart,
    guestCart: Cart,
  ): void {
    if (
      guestCart.isEmpty() ||
      customerCart.isEmpty() ||
      customerCart.branchId === guestCart.branchId
    ) {
      return;
    }

    throw new CartBranchConflictResolutionRequiredError({
      customerBranchId: customerCart.branchId!,
      guestBranchId: guestCart.branchId!,
      customerItemCount: customerCart.lineCount,
      guestItemCount: guestCart.lineCount,
    });
  }

  private validateMergeQuantities(customerCart: Cart, guestCart: Cart): void {
    for (const guestItem of guestCart.items) {
      const customerItem = customerCart.items.find(
        (item) => item.branchMenuItemId === guestItem.branchMenuItemId,
      );

      if (!customerItem) {
        continue;
      }

      CartQuantity.create(customerItem.quantity).add(
        CartQuantity.create(guestItem.quantity),
      );
    }
  }
}
