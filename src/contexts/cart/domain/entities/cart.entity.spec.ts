import { describe, expect, it } from 'vitest';

import { Cart, type ReconstituteCartInput } from './cart.js';

import { CartStatus } from '../enums/cart-status.enum.js';
import { CartOwnerType } from '../enums/cart-owner-type.enum.js';

import { InvalidCartDataError } from '../errors/invalid-cart-data.error.js';
import { CartNotActiveDomainError } from '../errors/cart-not-active.error.js';
import { CartBranchMismatchDomainError } from '../errors/cart-branch-mismatch.error.js';
import { CartItemNotFoundDomainError } from '../errors/cart-item-not-found.error.js';
import { CartCannotConvertEmptyDomainError } from '../errors/cart-cannot-convert-empty.error.js';
import { CartStatusTransitionNotAllowedDomainError } from '../errors/cart-status-transition-not-allowed.error.js';
import { CartOwnerMismatchDomainError } from '../errors/cart-owner-mismatch.error.js';
import { CartItemQuantityWouldBecomeNonPositiveDomainError } from '../errors/cart-item-quantity-would-become-non-positive.error.js';

import type { CartOwner } from '../types/cart-owner.type.js';

function createReconstituteInput(
  overrides: Partial<ReconstituteCartInput> = {},
): ReconstituteCartInput {
  return {
    id: 'cart-1',
    owner: {
      type: CartOwnerType.CUSTOMER,
      customerId: 'customer-1',
    },
    branchId: 'branch-1',
    items: [
      {
        id: 'cart-item-1',
        branchMenuItemId: 'bmi-1',
        quantity: 2,
        createdAt: new Date('2026-01-01T10:00:00.000Z'),
        updatedAt: new Date('2026-01-01T10:00:00.000Z'),
      },
    ],
    status: CartStatus.ACTIVE,
    convertedToOrderId: null,
    mergedIntoCartId: null,
    replacedByCartId: null,
    version: 1,
    createdAt: new Date('2026-01-01T10:00:00.000Z'),
    updatedAt: new Date('2026-01-01T11:00:00.000Z'),
    lastActivityAt: new Date('2026-01-01T10:30:00.000Z'),
    ...overrides,
  };
}

describe('Cart', () => {
  describe('create', () => {
    it('creates an empty active cart with null branchId and lifecycle references', () => {
      const cart = Cart.create({
        owner: {
          type: CartOwnerType.GUEST,
          guestId: ' guest-1 ',
        },
      });

      expect(cart).toBeInstanceOf(Cart);
      expect(cart.id.length).toBeGreaterThan(0);
      expect(cart.owner).toEqual({
        type: CartOwnerType.GUEST,
        guestId: 'guest-1',
      });
      expect(cart.branchId).toBeNull();
      expect(cart.items).toEqual([]);
      expect(cart.status).toBe(CartStatus.ACTIVE);
      expect(cart.convertedToOrderId).toBeNull();
      expect(cart.mergedIntoCartId).toBeNull();
      expect(cart.replacedByCartId).toBeNull();
      expect(cart.version).toBe(1);
      expect(cart.isActive()).toBe(true);
      expect(cart.isEmpty()).toBe(true);
      expect(cart.hasItems()).toBe(false);
    });

    it('rejects invalid owner definitions', () => {
      expect(() =>
        Cart.create({
          owner: {
            type: CartOwnerType.CUSTOMER,
            customerId: '   ',
          },
        }),
      ).toThrow(InvalidCartDataError);

      expect(() =>
        Cart.create({
          owner: {
            type: 'INVALID',
            guestId: 'g-1',
          } as unknown as CartOwner,
        }),
      ).toThrow(InvalidCartDataError);
    });
  });

  describe('reconstitute', () => {
    it('restores persisted state without regenerating IDs or timestamps', () => {
      const input = createReconstituteInput({ version: 4 });
      const cart = Cart.reconstitute(input);

      expect(cart.id).toBe('cart-1');
      expect(cart.version).toBe(4);
      expect(cart.branchId).toBe('branch-1');
      expect(cart.items).toHaveLength(1);
      expect(cart.createdAt).toEqual(input.createdAt);
      expect(cart.updatedAt).toEqual(input.updatedAt);
      expect(cart.lastActivityAt).toEqual(input.lastActivityAt);
    });

    it('prevents external mutation of items, owner, and timestamps', () => {
      const cart = Cart.reconstitute(createReconstituteInput());

      const items = cart.items;
      const owner = cart.owner;
      const createdAt = cart.createdAt;

      expect(Object.isFrozen(items)).toBe(true);
      expect(Object.isFrozen(items[0])).toBe(true);
      expect(Object.isFrozen(owner)).toBe(true);

      createdAt.setFullYear(2040);
      items[0].createdAt.setFullYear(2040);

      expect(cart.createdAt).toEqual(new Date('2026-01-01T10:00:00.000Z'));

      expect(cart.items[0].createdAt).toEqual(
        new Date('2026-01-01T10:00:00.000Z'),
      );
    });

    it('rejects empty cart with branchId or non-empty cart without branchId', () => {
      expect(() =>
        Cart.reconstitute(
          createReconstituteInput({
            items: [],
            branchId: 'branch-1',
          }),
        ),
      ).toThrow(InvalidCartDataError);

      expect(() =>
        Cart.reconstitute(
          createReconstituteInput({
            branchId: null,
          }),
        ),
      ).toThrow(InvalidCartDataError);
    });

    it('validates lifecycle references match status and forbids self-references', () => {
      expect(() =>
        Cart.reconstitute(
          createReconstituteInput({
            status: CartStatus.CONVERTED,
            convertedToOrderId: null,
          }),
        ),
      ).toThrow(InvalidCartDataError);

      expect(() =>
        Cart.reconstitute(
          createReconstituteInput({
            status: CartStatus.MERGED,
            mergedIntoCartId: 'cart-1',
          }),
        ),
      ).toThrow(InvalidCartDataError);

      expect(() =>
        Cart.reconstitute(
          createReconstituteInput({
            status: CartStatus.REPLACED,
            replacedByCartId: 'cart-1',
          }),
        ),
      ).toThrow(InvalidCartDataError);

      expect(() =>
        Cart.reconstitute(
          createReconstituteInput({
            status: CartStatus.ACTIVE,
            mergedIntoCartId: 'cart-2',
          }),
        ),
      ).toThrow(InvalidCartDataError);
    });
  });

  describe('item operations & single-branch invariant', () => {
    it('sets branchId on first item, adds same-branch items, and merges duplicate branchMenuItemId quantities', () => {
      const cart = Cart.create({
        owner: {
          type: CartOwnerType.GUEST,
          guestId: 'guest-1',
        },
      });

      const first = cart.addItem({
        branchId: 'branch-vanak',
        branchMenuItemId: 'bmi-kebab',
        quantity: 2,
      });

      expect(cart.branchId).toBe('branch-vanak');
      expect(cart.lineCount).toBe(1);
      expect(first.quantity).toBe(2);

      const merged = cart.addItem({
        branchId: 'branch-vanak',
        branchMenuItemId: 'bmi-kebab',
        quantity: 3,
      });

      expect(cart.lineCount).toBe(1);
      expect(merged.id).toBe(first.id);
      expect(merged.quantity).toBe(5);

      cart.addItem({
        branchId: 'branch-vanak',
        branchMenuItemId: 'bmi-doogh',
        quantity: 1,
      });

      expect(cart.lineCount).toBe(2);
    });

    it('rejects adding an item from a different branch without modifying the cart', () => {
      const cart = Cart.create({
        owner: {
          type: CartOwnerType.CUSTOMER,
          customerId: 'customer-1',
        },
      });

      cart.addItem({
        branchId: 'branch-vanak',
        branchMenuItemId: 'bmi-1',
        quantity: 1,
      });

      expect(() =>
        cart.addItem({
          branchId: 'branch-ekbatan',
          branchMenuItemId: 'bmi-2',
          quantity: 1,
        }),
      ).toThrow(CartBranchMismatchDomainError);

      expect(cart.branchId).toBe('branch-vanak');
      expect(cart.lineCount).toBe(1);
    });

    it('removes item and resets branchId to null when the final item is removed', () => {
      const cart = Cart.create({
        owner: {
          type: CartOwnerType.GUEST,
          guestId: 'guest-1',
        },
      });

      const item1 = cart.addItem({
        branchId: 'branch-1',
        branchMenuItemId: 'bmi-1',
        quantity: 2,
      });

      const item2 = cart.addItem({
        branchId: 'branch-1',
        branchMenuItemId: 'bmi-2',
        quantity: 1,
      });

      cart.removeItem(item1.id);

      expect(cart.lineCount).toBe(1);
      expect(cart.branchId).toBe('branch-1');

      cart.removeItem(item2.id);

      expect(cart.isEmpty()).toBe(true);
      expect(cart.branchId).toBeNull();

      // The cart can now be used for another branch.
      cart.addItem({
        branchId: 'branch-2',
        branchMenuItemId: 'bmi-3',
        quantity: 1,
      });

      expect(cart.branchId).toBe('branch-2');
    });

    it('throws CartItemNotFoundDomainError when removing or updating an unknown item', () => {
      const cart = Cart.create({
        owner: {
          type: CartOwnerType.GUEST,
          guestId: 'guest-1',
        },
      });

      expect(() => cart.removeItem('missing')).toThrow(
        CartItemNotFoundDomainError,
      );

      expect(() => cart.changeItemQuantity('missing', 2)).toThrow(
        CartItemNotFoundDomainError,
      );
    });

    it('changes, increases, and decreases item quantity, removing item when decrement reaches zero', () => {
      const cart = Cart.create({
        owner: {
          type: CartOwnerType.CUSTOMER,
          customerId: 'customer-1',
        },
      });

      const item = cart.addItem({
        branchId: 'branch-1',
        branchMenuItemId: 'bmi-1',
        quantity: 2,
      });

      cart.changeItemQuantity(item.id, 4);

      expect(cart.items[0].quantity).toBe(4);

      expect(() => cart.changeItemQuantity(item.id, 0)).toThrow(
        InvalidCartDataError,
      );

      cart.increaseItemQuantity(item.id, 2);

      expect(cart.items[0].quantity).toBe(6);

      cart.decreaseItemQuantity(item.id, 4);

      expect(cart.items[0].quantity).toBe(2);

      expect(() => cart.decreaseItemQuantity(item.id, 3)).toThrow(
        CartItemQuantityWouldBecomeNonPositiveDomainError,
      );

      // Decreasing the final units removes the item and clears branchId.
      cart.decreaseItemQuantity(item.id, 2);

      expect(cart.isEmpty()).toBe(true);
      expect(cart.branchId).toBeNull();
    });

    it('clears all items and resets branchId, and is idempotent when already empty', () => {
      const cart = Cart.create({
        owner: {
          type: CartOwnerType.GUEST,
          guestId: 'guest-1',
        },
      });

      cart.clear();

      expect(cart.isEmpty()).toBe(true);
      expect(cart.branchId).toBeNull();

      cart.addItem({
        branchId: 'branch-1',
        branchMenuItemId: 'bmi-1',
        quantity: 1,
      });

      cart.clear();

      expect(cart.isEmpty()).toBe(true);
      expect(cart.branchId).toBeNull();
    });

    it('rejects item mutations when cart is not ACTIVE', () => {
      const cart = Cart.reconstitute(
        createReconstituteInput({
          status: CartStatus.ABANDONED,
        }),
      );

      expect(() =>
        cart.addItem({
          branchId: 'branch-1',
          branchMenuItemId: 'bmi-2',
          quantity: 1,
        }),
      ).toThrow(CartNotActiveDomainError);

      expect(() => cart.removeItem('cart-item-1')).toThrow(
        CartNotActiveDomainError,
      );

      expect(() => cart.changeItemQuantity('cart-item-1', 3)).toThrow(
        CartNotActiveDomainError,
      );

      expect(() => cart.clear()).toThrow(CartNotActiveDomainError);
    });
  });

  describe('ownership', () => {
    it('claims a guest cart for a customer and checks ownership', () => {
      const cart = Cart.create({
        owner: {
          type: CartOwnerType.GUEST,
          guestId: 'guest-1',
        },
      });

      expect(cart.isOwnedByGuest('guest-1')).toBe(true);
      expect(cart.isOwnedByCustomer('customer-1')).toBe(false);

      cart.claimByCustomer('customer-1');

      expect(cart.isOwnedByCustomer('customer-1')).toBe(true);
      expect(cart.isOwnedByGuest('guest-1')).toBe(false);

      // Idempotent for the same customer.
      cart.claimByCustomer('customer-1');

      // Rejected for another customer.
      expect(() => cart.claimByCustomer('customer-2')).toThrow(
        CartOwnerMismatchDomainError,
      );
    });

    it('rejects claiming a terminal cart', () => {
      const cart = Cart.reconstitute(
        createReconstituteInput({
          owner: {
            type: CartOwnerType.GUEST,
            guestId: 'guest-1',
          },
          status: CartStatus.EXPIRED,
        }),
      );

      expect(() => cart.claimByCustomer('customer-1')).toThrow(
        CartNotActiveDomainError,
      );
    });
  });

  describe('lifecycle transitions', () => {
    it('converts a non-empty cart and rejects converting an empty cart', () => {
      const emptyCart = Cart.create({
        owner: {
          type: CartOwnerType.CUSTOMER,
          customerId: 'customer-1',
        },
      });

      expect(() => emptyCart.markAsConverted('order-1')).toThrow(
        CartCannotConvertEmptyDomainError,
      );

      const cart = Cart.create({
        owner: {
          type: CartOwnerType.CUSTOMER,
          customerId: 'customer-1',
        },
      });

      cart.addItem({
        branchId: 'branch-1',
        branchMenuItemId: 'bmi-1',
        quantity: 1,
      });

      cart.markAsConverted('order-1');

      expect(cart.status).toBe(CartStatus.CONVERTED);
      expect(cart.convertedToOrderId).toBe('order-1');

      // Idempotent for the same orderId.
      cart.markAsConverted('order-1');

      expect(() => cart.markAsConverted('order-2')).toThrow(
        CartStatusTransitionNotAllowedDomainError,
      );

      expect(() => cart.resume()).toThrow(
        CartStatusTransitionNotAllowedDomainError,
      );
    });

    it('marks a cart as MERGED and rejects invalid transitions', () => {
      const mergedCart = Cart.create({
        owner: {
          type: CartOwnerType.GUEST,
          guestId: 'g-1',
        },
      });

      expect(() => mergedCart.markAsMerged(mergedCart.id)).toThrow(
        InvalidCartDataError,
      );

      mergedCart.markAsMerged('target-cart-1');

      expect(mergedCart.status).toBe(CartStatus.MERGED);
      expect(mergedCart.mergedIntoCartId).toBe('target-cart-1');

      expect(() => mergedCart.markAsExpired()).toThrow(
        CartStatusTransitionNotAllowedDomainError,
      );
    });

    it('marks a cart as REPLACED', () => {
      const replacedCart = Cart.create({
        owner: {
          type: CartOwnerType.GUEST,
          guestId: 'g-2',
        },
      });

      replacedCart.markAsReplaced('replacement-cart-1');

      expect(replacedCart.status).toBe(CartStatus.REPLACED);
      expect(replacedCart.replacedByCartId).toBe('replacement-cart-1');
    });

    it('abandons and resumes a cart', () => {
      const abandonableCart = Cart.create({
        owner: {
          type: CartOwnerType.CUSTOMER,
          customerId: 'c-1',
        },
      });

      abandonableCart.markAsAbandoned();

      expect(abandonableCart.isAbandoned()).toBe(true);

      abandonableCart.resume();

      expect(abandonableCart.isActive()).toBe(true);
    });

    it('expires an abandoned cart and prevents resuming it', () => {
      const cart = Cart.create({
        owner: {
          type: CartOwnerType.CUSTOMER,
          customerId: 'c-1',
        },
      });

      cart.markAsAbandoned();
      cart.markAsExpired();

      expect(cart.status).toBe(CartStatus.EXPIRED);

      expect(() => cart.resume()).toThrow(
        CartStatusTransitionNotAllowedDomainError,
      );
    });
  });
});
