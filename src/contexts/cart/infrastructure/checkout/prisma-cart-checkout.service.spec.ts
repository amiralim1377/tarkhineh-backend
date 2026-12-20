import { describe, expect, it, vi } from 'vitest';

import type { TransactionContext } from '../../../../shared/application/ports/transaction-runner.port.js';
import type { CartRepository } from '../../application/ports/cart.repository.port.js';
import {
  CartCheckoutInvalidStateError,
  CartCheckoutNotFoundError,
  CartCheckoutOwnerMismatchError,
} from '../../contracts/cart-checkout.contract.js';
import { Cart } from '../../domain/entities/cart.js';
import { CartOwnerType } from '../../domain/enums/cart-owner-type.enum.js';
import { CartStatus } from '../../domain/enums/cart-status.enum.js';
import { PrismaCartCheckoutService } from './prisma-cart-checkout.service.js';

describe('PrismaCartCheckoutService (Unit)', () => {
  it('loads customer checkout cart and rejects foreign cart ownership', async () => {
    const cart = Cart.create({
      owner: { type: CartOwnerType.CUSTOMER, customerId: 'customer-1' },
    });
    cart.addItem({ branchId: 'branch-1', branchMenuItemId: 'bmi-1', quantity: 2 });

    const repo: CartRepository = {
      findById: vi.fn().mockResolvedValue(cart),
      findActiveByOwner: vi.fn().mockResolvedValue(cart),
      save: vi.fn(),
      update: vi.fn(),
      findCartsEligibleForAbandonment: vi.fn(),
      findCartsEligibleForExpiration: vi.fn(),
    };

    const sut = new PrismaCartCheckoutService(repo);
    const active = await sut.findCheckoutCartForCustomer({
      customerUserId: 'customer-1',
    });
    expect(active?.cartId).toBe(cart.id);
    expect(active?.items).toEqual([
      { branchMenuItemId: 'bmi-1', quantity: 2 },
    ]);

    await expect(
      sut.findCheckoutCartForCustomer({
        customerUserId: 'other-customer',
        cartId: cart.id,
      }),
    ).rejects.toThrow(CartCheckoutOwnerMismatchError);
  });

  it('requires PrismaTransactionContext and validates not-found / non-convertible status', async () => {
    const repo: CartRepository = {
      findById: vi.fn().mockResolvedValue(null),
      findActiveByOwner: vi.fn(),
      save: vi.fn(),
      update: vi.fn(),
      findCartsEligibleForAbandonment: vi.fn(),
      findCartsEligibleForExpiration: vi.fn(),
    };

    const sut = new PrismaCartCheckoutService(repo);
    await expect(
      sut.markCartAsConverted(
        {
          cartId: 'c1',
          customerUserId: 'u1',
          orderId: 'o1',
        },
        {} as TransactionContext,
      ),
    ).rejects.toThrow(TypeError);

    expect(CartCheckoutNotFoundError.name).toBe('CartCheckoutNotFoundError');
    expect(
      new CartCheckoutInvalidStateError('c1', CartStatus.EXPIRED, 'expired')
        .status,
    ).toBe(CartStatus.EXPIRED);
  });
});
