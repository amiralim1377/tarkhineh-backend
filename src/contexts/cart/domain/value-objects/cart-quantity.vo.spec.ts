import { describe, expect, it } from 'vitest';
import { CartQuantity } from './cart-quantity.vo.js';
import {
  CART_CODE,
  InvalidCartDataError,
} from '../errors/invalid-cart-data.error.js';

describe('CartQuantity', () => {
  describe('create', () => {
    it('creates a valid quantity for positive safe integers', () => {
      const q1 = CartQuantity.create(1);
      const q2 = CartQuantity.create(42);
      const qMax = CartQuantity.create(Number.MAX_SAFE_INTEGER);

      expect(q1.getValue()).toBe(1);
      expect(q2.getValue()).toBe(42);
      expect(qMax.getValue()).toBe(Number.MAX_SAFE_INTEGER);
    });

    it('rejects zero and negative numbers', () => {
      for (const invalid of [0, -1, -100]) {
        expect(() => CartQuantity.create(invalid)).toThrow(
          InvalidCartDataError,
        );
      }
    });

    it('rejects floating-point numbers', () => {
      for (const invalid of [0.5, 1.5, 3.14]) {
        expect(() => CartQuantity.create(invalid)).toThrow(
          InvalidCartDataError,
        );
      }
    });

    it('rejects NaN, Infinity, and -Infinity', () => {
      for (const invalid of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
        expect(() => CartQuantity.create(invalid)).toThrow(
          InvalidCartDataError,
        );
      }
    });

    it('rejects integers outside safe integer bounds', () => {
      expect(() => CartQuantity.create(Number.MAX_SAFE_INTEGER + 1)).toThrow(
        InvalidCartDataError,
      );
    });

    it('exposes CART.QUANTITY_INVALID error code on rejection', () => {
      try {
        CartQuantity.create(0);
        expect.unreachable();
      } catch (error) {
        expect(error).toBeInstanceOf(InvalidCartDataError);
        expect((error as InvalidCartDataError).code).toBe(
          CART_CODE.QUANTITY_INVALID,
        );
      }
    });
  });

  describe('equals', () => {
    it('returns true when two quantities have the same value and false otherwise', () => {
      const a = CartQuantity.create(3);
      const b = CartQuantity.create(3);
      const c = CartQuantity.create(4);

      expect(a.equals(b)).toBe(true);
      expect(a.equals(c)).toBe(false);
    });
  });

  describe('add', () => {
    it('returns a new CartQuantity with summed value without mutating operands', () => {
      const a = CartQuantity.create(2);
      const b = CartQuantity.create(5);

      const sum = a.add(b);

      expect(sum.getValue()).toBe(7);
      expect(a.getValue()).toBe(2);
      expect(b.getValue()).toBe(5);
    });

    it('rejects addition that overflows safe integer bounds', () => {
      const max = CartQuantity.create(Number.MAX_SAFE_INTEGER);
      const one = CartQuantity.create(1);

      expect(() => max.add(one)).toThrow(InvalidCartDataError);
    });
  });
});
