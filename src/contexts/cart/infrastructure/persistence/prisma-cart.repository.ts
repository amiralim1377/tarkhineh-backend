import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { ActiveCartAlreadyExistsError } from '../../application/errors/active-cart-already-exists.error.js';
import { CartConcurrencyConflictError } from '../../application/errors/cart-concurrency-conflict.error.js';
import type { CartRepository } from '../../application/ports/cart.repository.port.js';
import type { Cart } from '../../domain/entities/cart.js';
import type { CartOwner } from '../../domain/types/cart-owner.type.js';
import {
  PrismaCartMapper,
  type PrismaCartRecord,
} from './mappers/prisma-cart.mapper.js';

type CartPrismaClient = Pick<Prisma.TransactionClient, 'cart' | 'cartItem'>;

const CART_INCLUDE = {
  items: {
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  },
} satisfies Prisma.CartInclude;

@Injectable()
export class PrismaCartRepository implements CartRepository {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: CartPrismaClient,
  ) {}

  async findById(cartId: string): Promise<Cart | null> {
    const normalizedId = cartId.trim();

    if (!normalizedId) {
      return null;
    }

    let record: PrismaCartRecord | null;

    try {
      record = await this.prisma.cart.findUnique({
        where: { id: normalizedId },
        include: CART_INCLUDE,
      });
    } catch (error) {
      if (this.isSerializationConflict(error)) {
        throw error;
      }

      throw normalizePrismaError(error);
    }

    if (!record) {
      return null;
    }

    return PrismaCartMapper.toDomain(record);
  }

  async findActiveByOwner(owner: CartOwner): Promise<Cart | null> {
    const where: Prisma.CartWhereInput =
      owner.type === 'CUSTOMER'
        ? {
            ownerType: 'CUSTOMER',
            customerId: owner.customerId,
            status: 'ACTIVE',
          }
        : {
            ownerType: 'GUEST',
            guestId: owner.guestId,
            status: 'ACTIVE',
          };

    let record: PrismaCartRecord | null;

    try {
      record = await this.prisma.cart.findFirst({
        where,
        include: CART_INCLUDE,
      });
    } catch (error) {
      if (this.isSerializationConflict(error)) {
        throw error;
      }

      throw normalizePrismaError(error);
    }

    if (!record) {
      return null;
    }

    return PrismaCartMapper.toDomain(record);
  }

  async findCartsEligibleForAbandonment(
    abandonmentBefore: Date,
    expirationBefore: Date,
    limit: number,
  ): Promise<string[]> {
    this.validateBatchLimit(limit);
    this.validateDate(abandonmentBefore, 'abandonmentBefore');
    this.validateDate(expirationBefore, 'expirationBefore');

    if (expirationBefore.getTime() >= abandonmentBefore.getTime()) {
      throw new RangeError(
        'Expiration cutoff must be earlier than abandonment cutoff.',
      );
    }

    try {
      const carts = await this.prisma.cart.findMany({
        where: {
          status: 'ACTIVE',
          lastActivityAt: {
            lte: abandonmentBefore,
            gt: expirationBefore,
          },
        },
        orderBy: [{ lastActivityAt: 'asc' }, { id: 'asc' }],
        take: limit,
        select: {
          id: true,
        },
      });

      return carts.map((cart) => cart.id);
    } catch (error) {
      if (this.isSerializationConflict(error)) {
        throw error;
      }

      throw normalizePrismaError(error);
    }
  }

  async findCartsEligibleForExpiration(
    expirationBefore: Date,
    limit: number,
  ): Promise<string[]> {
    this.validateBatchLimit(limit);
    this.validateDate(expirationBefore, 'expirationBefore');

    try {
      const carts = await this.prisma.cart.findMany({
        where: {
          status: {
            in: ['ACTIVE', 'ABANDONED'],
          },
          lastActivityAt: {
            lte: expirationBefore,
          },
        },
        orderBy: [{ lastActivityAt: 'asc' }, { id: 'asc' }],
        take: limit,
        select: {
          id: true,
        },
      });

      return carts.map((cart) => cart.id);
    } catch (error) {
      if (this.isSerializationConflict(error)) {
        throw error;
      }

      throw normalizePrismaError(error);
    }
  }

  async save(cart: Cart): Promise<void> {
    const data = PrismaCartMapper.toPersistence(cart);

    try {
      await this.prisma.cart.create({
        data: {
          ...data,
          items: {
            create: cart.items.map((item) => ({
              id: item.id,
              branchMenuItemId: item.branchMenuItemId,
              quantity: item.quantity,
              createdAt: item.createdAt,
              updatedAt: item.updatedAt,
            })),
          },
        },
      });
    } catch (error) {
      if (this.isSerializationConflict(error)) {
        throw error;
      }

      if (this.isActiveCartUniqueViolation(error)) {
        throw new ActiveCartAlreadyExistsError(cart.owner.type);
      }

      throw normalizePrismaError(error);
    }
  }

  async update(cart: Cart): Promise<void> {
    const run = async (client: CartPrismaClient): Promise<void> => {
      const data = PrismaCartMapper.toPersistence(cart);

      const updateResult = await client.cart.updateMany({
        where: {
          id: cart.id,
          version: cart.version,
        },
        data: {
          ownerType: data.ownerType,
          customerId: data.customerId,
          guestId: data.guestId,
          branchId: data.branchId,
          status: data.status,
          convertedToOrderId: data.convertedToOrderId,
          mergedIntoCartId: data.mergedIntoCartId,
          replacedByCartId: data.replacedByCartId,
          version: {
            increment: 1,
          },
          updatedAt: data.updatedAt,
          lastActivityAt: data.lastActivityAt,
        },
      });

      if (updateResult.count === 0) {
        throw new CartConcurrencyConflictError(cart.id);
      }

      const currentItemIds = cart.items.map((item) => item.id);

      await client.cartItem.deleteMany({
        where: {
          cartId: cart.id,
          ...(currentItemIds.length > 0
            ? { id: { notIn: currentItemIds } }
            : {}),
        },
      });

      for (const item of cart.items) {
        await client.cartItem.upsert({
          where: { id: item.id },
          create: {
            id: item.id,
            cartId: cart.id,
            branchMenuItemId: item.branchMenuItemId,
            quantity: item.quantity,
            createdAt: item.createdAt,
            updatedAt: item.updatedAt,
          },
          update: {
            quantity: item.quantity,
            updatedAt: item.updatedAt,
          },
        });
      }
    };

    try {
      const maybePrismaService = this.prisma as Partial<PrismaService>;

      if (typeof maybePrismaService.$transaction === 'function') {
        await maybePrismaService.$transaction(async (tx) => run(tx));
      } else {
        await run(this.prisma);
      }
    } catch (error) {
      if (
        error instanceof CartConcurrencyConflictError ||
        this.isSerializationConflict(error)
      ) {
        throw error;
      }

      if (this.isActiveCartUniqueViolation(error)) {
        throw new ActiveCartAlreadyExistsError(cart.owner.type);
      }

      throw normalizePrismaError(error);
    }
  }

  private isSerializationConflict(error: unknown): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2034'
    );
  }

  private isActiveCartUniqueViolation(error: unknown): boolean {
    if (
      !(error instanceof Prisma.PrismaClientKnownRequestError) ||
      error.code !== 'P2002'
    ) {
      return false;
    }

    const target = error.meta?.target;
    const normalizedTarget = (
      Array.isArray(target)
        ? target.join('_')
        : typeof target === 'string'
          ? target
          : ''
    ).toLowerCase();

    const driverAdapterError = error.meta?.driverAdapterError as
      { cause?: { constraint?: { index?: string } } } | undefined;
    const constraintIndex = (
      driverAdapterError?.cause?.constraint?.index ?? ''
    ).toLowerCase();

    const message = error.message.toLowerCase();
    const haystack = `${normalizedTarget} ${constraintIndex} ${message}`;

    return (
      haystack.includes('customerid') ||
      haystack.includes('guestid') ||
      haystack.includes('cart_customerid_key') ||
      haystack.includes('cart_guestid_key')
    );
  }

  private validateBatchLimit(limit: number): void {
    if (!Number.isSafeInteger(limit) || limit <= 0) {
      throw new RangeError('Limit must be a positive safe integer.');
    }
  }

  private validateDate(date: Date, field: string): void {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
      throw new TypeError(`${field} must be a valid date.`);
    }
  }
}
