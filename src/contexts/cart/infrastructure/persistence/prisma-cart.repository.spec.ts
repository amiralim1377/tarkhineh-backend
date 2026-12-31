import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '../../../../generated/prisma/client.js';
import { ActiveCartAlreadyExistsError } from '../../application/errors/active-cart-already-exists.error.js';
import { CartConcurrencyConflictError } from '../../application/errors/cart-concurrency-conflict.error.js';
import { Cart } from '../../domain/entities/cart.js';
import { CartOwnerType } from '../../domain/enums/cart-owner-type.enum.js';
import { PrismaCartRepository } from './prisma-cart.repository.js';

describe('PrismaCartRepository', () => {
  let prisma: {
    cart: {
      findUnique: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
    };
    cartItem: {
      deleteMany: ReturnType<typeof vi.fn>;
      upsert: ReturnType<typeof vi.fn>;
    };
  };
  let repository: PrismaCartRepository;

  beforeEach(() => {
    prisma = {
      cart: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        create: vi.fn(),
        updateMany: vi.fn(),
      },
      cartItem: {
        deleteMany: vi.fn(),
        upsert: vi.fn(),
      },
    };
    repository = new PrismaCartRepository(prisma as never);
  });

  it('throws ActiveCartAlreadyExistsError on P2002 active-cart unique violation', async () => {
    const cart = Cart.create({
      owner: { type: CartOwnerType.CUSTOMER, customerId: 'customer-1' },
    });
    const p2002 = new Prisma.PrismaClientKnownRequestError('Unique failed', {
      code: 'P2002',
      clientVersion: 'test',
      meta: { target: ['customerId'] },
    });

    prisma.cart.create.mockRejectedValue(p2002);

    await expect(repository.save(cart)).rejects.toThrow(
      ActiveCartAlreadyExistsError,
    );
  });

  it('throws CartConcurrencyConflictError when optimistic version check fails on update', async () => {
    const cart = Cart.create({
      owner: { type: CartOwnerType.GUEST, guestId: 'guest-1' },
    });
    prisma.cart.updateMany.mockResolvedValue({ count: 0 });

    await expect(repository.update(cart)).rejects.toThrow(
      CartConcurrencyConflictError,
    );
  });

  it('propagates P2034 serialization errors for TransactionRunner retry', async () => {
    const cart = Cart.create({
      owner: { type: CartOwnerType.GUEST, guestId: 'guest-1' },
    });
    const p2034 = new Prisma.PrismaClientKnownRequestError('Conflict', {
      code: 'P2034',
      clientVersion: 'test',
    });

    prisma.cart.create.mockRejectedValue(p2034);

    await expect(repository.save(cart)).rejects.toBe(p2034);
  });
});
