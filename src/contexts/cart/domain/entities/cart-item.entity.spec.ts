import { describe, expect, it } from 'vitest';
import {
  CartItem,
  type ReconstituteCartItemInput,
} from './cart-item.js';
import {
  CART_CODE,
  InvalidCartDataError,
} from '../errors/invalid-cart-data.error.js';
import { CartItemQuantityDecreaseExceedsCurrentDomainError } from '../errors/cart-item-quantity-decrease-exceeds-current.error.js';

function createReconstituteInput(
  overrides: Partial<ReconstituteCartItemInput> = {},
): ReconstituteCartItemInput {
  return {
    id: 'cart-item-1',
    branchMenuItemId: 'branch-menu-item-1',
    quantity: 2,
    createdAt: new Date('2026-01-01T10:00:00.000Z'),
    updatedAt: new Date('2026-01-02T10:00:00.000Z'),
    ...overrides,
  };
}

describe('CartItem', () => {
  describe('create', () => {
    it('creates a cart item with generated ID when omitted and valid quantity', () => {
      const item = CartItem.create({
        branchMenuItemId: ' branch-menu-item-1 ',
        quantity: 3,
      });

      expect(item).toBeInstanceOf(CartItem);
      expect(item.id.length).toBeGreaterThan(0);
      expect(item.branchMenuItemId).toBe('branch-menu-item-1');
      expect(item.quantity.getValue()).toBe(3);
      expect(item.createdAt).toEqual(item.updatedAt);
    });

    it('creates a cart item with an explicit ID', () => {
      const item = CartItem.create({
        id: ' item-123 ',
        branchMenuItemId: 'bmi-1',
        quantity: 1,
      });

      expect(item.id).toBe('item-123');
    });

    it('rejects empty explicit ID, empty branchMenuItemId, and non-positive quantity', () => {
      expect(() =>
        CartItem.create({
          id: '   ',
          branchMenuItemId: 'bmi-1',
          quantity: 1,
        }),
      ).toThrow(InvalidCartDataError);

      expect(() =>
        CartItem.create({
          branchMenuItemId: '   ',
          quantity: 1,
        }),
      ).toThrow(InvalidCartDataError);

      expect(() =>
        CartItem.create({
          branchMenuItemId: 'bmi-1',
          quantity: 0,
        }),
      ).toThrow(InvalidCartDataError);
    });
  });

  describe('reconstitute', () => {
    it('restores persisted properties and protects internal timestamps', () => {
      const input = createReconstituteInput();
      const item = CartItem.reconstitute(input);

      expect(item.id).toBe(input.id);
      expect(item.branchMenuItemId).toBe(input.branchMenuItemId);
      expect(item.quantity.getValue()).toBe(2);
      expect(item.createdAt).toEqual(input.createdAt);
      expect(item.updatedAt).toEqual(input.updatedAt);

      input.createdAt.setFullYear(2030);
      item.createdAt.setFullYear(2040);
      item.updatedAt.setFullYear(2040);

      expect(item.createdAt).toEqual(new Date('2026-01-01T10:00:00.000Z'));
      expect(item.updatedAt).toEqual(new Date('2026-01-02T10:00:00.000Z'));
    });

    it('rejects empty ID on reconstitution', () => {
      expect(() =>
        CartItem.reconstitute(createReconstituteInput({ id: '   ' })),
      ).toThrow(InvalidCartDataError);
    });

    it('rejects invalid or inverted timestamps', () => {
      expect(() =>
        CartItem.reconstitute(
          createReconstituteInput({ createdAt: new Date('invalid') }),
        ),
      ).toThrow(InvalidCartDataError);

      try {
        CartItem.reconstitute(
          createReconstituteInput({
            createdAt: new Date('2026-01-03T10:00:00.000Z'),
            updatedAt: new Date('2026-01-02T10:00:00.000Z'),
          }),
        );
        expect.unreachable();
      } catch (error) {
        expect(error).toBeInstanceOf(InvalidCartDataError);
        expect((error as InvalidCartDataError).code).toBe(
          CART_CODE.TIMESTAMPS_INVALID,
        );
      }
    });
  });

  describe('quantity mutations', () => {
    it('changes quantity and updates updatedAt only when quantity differs', () => {
      const item = CartItem.reconstitute(createReconstituteInput({ quantity: 2 }));
      const before = item.updatedAt;

      item.changeQuantity(2);
      expect(item.updatedAt).toEqual(before);

      item.changeQuantity(5);
      expect(item.quantity.getValue()).toBe(5);
      expect(item.updatedAt.getTime()).toBeGreaterThanOrEqual(before.getTime());
    });

    it('increases quantity safely and rejects overflow', () => {
      const item = CartItem.create({
        branchMenuItemId: 'bmi-1',
        quantity: 3,
      });

      item.increaseQuantity(2);
      expect(item.quantity.getValue()).toBe(5);

      const maxItem = CartItem.create({
        branchMenuItemId: 'bmi-2',
        quantity: Number.MAX_SAFE_INTEGER,
      });

      expect(() => maxItem.increaseQuantity(1)).toThrow(InvalidCartDataError);
    });

    it('decreases quantity and rejects decrement to zero or beyond current quantity', () => {
      const item = CartItem.create({
        branchMenuItemId: 'bmi-1',
        quantity: 4,
      });

      item.decreaseQuantity(1);
      expect(item.quantity.getValue()).toBe(3);

      expect(() => item.decreaseQuantity(3)).toThrow(
        CartItemQuantityDecreaseExceedsCurrentDomainError,
      );
      expect(() => item.decreaseQuantity(5)).toThrow(
        CartItemQuantityDecreaseExceedsCurrentDomainError,
      );
    });

    it('rejects non-positive quantities on change, increase, and decrease', () => {
      const item = CartItem.create({
        branchMenuItemId: 'bmi-1',
        quantity: 3,
      });

      expect(() => item.changeQuantity(0)).toThrow(InvalidCartDataError);
      expect(() => item.increaseQuantity(0)).toThrow(InvalidCartDataError);
      expect(() => item.decreaseQuantity(0)).toThrow(InvalidCartDataError);
    });
  });

  describe('identity checks', () => {
    it('matches normalized branchMenuItemId', () => {
      const item = CartItem.create({
        branchMenuItemId: 'bmi-1',
        quantity: 1,
      });

      expect(item.isForBranchMenuItem(' bmi-1 ')).toBe(true);
      expect(item.isForBranchMenuItem('bmi-2')).toBe(false);
      expect(item.isForBranchMenuItem('   ')).toBe(false);
    });
  });
});
