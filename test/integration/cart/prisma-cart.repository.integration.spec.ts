import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../../../src/generated/prisma/client.js';
import { PrismaTransactionRunner } from '../../../src/prisma/transaction/prisma-transaction-runner.js';
import { PrismaService } from '../../../src/prisma/prisma.service.js';
import { ActiveCartAlreadyExistsError } from '../../../src/contexts/cart/application/errors/active-cart-already-exists.error.js';
import { CartConcurrencyConflictError } from '../../../src/contexts/cart/application/errors/cart-concurrency-conflict.error.js';
import { Cart } from '../../../src/contexts/cart/domain/entities/cart.js';
import { CartOwnerType } from '../../../src/contexts/cart/domain/enums/cart-owner-type.enum.js';
import { CartStatus } from '../../../src/contexts/cart/domain/enums/cart-status.enum.js';
import { PrismaCartRepository } from '../../../src/contexts/cart/infrastructure/persistence/prisma-cart.repository.js';
import { PrismaCartUnitOfWork } from '../../../src/contexts/cart/infrastructure/persistence/prisma-cart.unit-of-work.js';
import { PrismaGuestCartSessionRepository } from '../../../src/contexts/cart/infrastructure/persistence/prisma-guest-cart-session.repository.js';
import { PrismaPublicBranchMenuItemLookupRepository } from '../../../src/contexts/menu/infrastructure/persistence/prisma-public-branch-menu-item-lookup.repository.js';
import { registerIntegrationTestInfrastructure } from '../infrastructure/testing/integration-test-infrastructure.js';
import { registerMenuIntegrationTestContext } from '../menu/menu-integration-test-context.js';

const infrastructure = registerIntegrationTestInfrastructure();
const menuContext = registerMenuIntegrationTestContext(infrastructure);

describe('Cart Persistence & Menu Lookup (Integration)', () => {
  let prisma: PrismaClient;
  let cartRepository: PrismaCartRepository;
  let guestSessionRepository: PrismaGuestCartSessionRepository;
  let unitOfWork: PrismaCartUnitOfWork;
  let menuLookup: PrismaPublicBranchMenuItemLookupRepository;

  beforeEach(() => {
    prisma = infrastructure.database.client;
    cartRepository = new PrismaCartRepository(prisma);
    guestSessionRepository = new PrismaGuestCartSessionRepository(prisma);
    const runner = new PrismaTransactionRunner(prisma as unknown as PrismaService);
    unitOfWork = new PrismaCartUnitOfWork(runner);
    menuLookup = new PrismaPublicBranchMenuItemLookupRepository(prisma);
  });

  function registerCartCleanup(cartId: string): void {
    infrastructure.cleanup.add(async () => {
      await prisma.cart.deleteMany({ where: { id: cartId } });
    });
  }

  function registerGuestSessionCleanup(sessionId: string): void {
    infrastructure.cleanup.add(async () => {
      await prisma.guestCartSession.deleteMany({ where: { id: sessionId } });
    });
  }

  it('persists and reconstitutes a Cart with items and updates optimistic version', async () => {
    const customerId = `cust-${randomUUID()}`;
    const cart = Cart.create({
      owner: { type: CartOwnerType.CUSTOMER, customerId },
    });
    registerCartCleanup(cart.id);

    const added = cart.addItem({
      branchId: 'branch-1',
      branchMenuItemId: 'bmi-1',
      quantity: 2,
    });
    cart.addItem({
      branchId: 'branch-1',
      branchMenuItemId: 'bmi-2',
      quantity: 1,
    });

    await cartRepository.save(cart);

    const loaded = await cartRepository.findActiveByOwner({
      type: CartOwnerType.CUSTOMER,
      customerId,
    });

    expect(loaded).not.toBeNull();
    expect(loaded?.id).toBe(cart.id);
    expect(loaded?.version).toBe(1);
    expect(loaded?.branchId).toBe('branch-1');
    expect(loaded?.items).toHaveLength(2);

    loaded!.changeItemQuantity(added.id, 5);
    await cartRepository.update(loaded!);

    // Stale version update must fail with CartConcurrencyConflictError
    await expect(cartRepository.update(cart)).rejects.toThrow(
      CartConcurrencyConflictError,
    );

    const reloaded = await cartRepository.findById(cart.id);
    expect(reloaded?.version).toBe(2);
    expect(reloaded?.items.find((i) => i.id === added.id)?.quantity).toBe(5);
  });

  it('enforces at most one ACTIVE cart per customer and per guest via PostgreSQL partial unique indexes', async () => {
    const customerId = `cust-${randomUUID()}`;
    const firstCustomerCart = Cart.create({
      owner: { type: CartOwnerType.CUSTOMER, customerId },
    });
    const secondCustomerCart = Cart.create({
      owner: { type: CartOwnerType.CUSTOMER, customerId },
    });
    registerCartCleanup(firstCustomerCart.id);
    registerCartCleanup(secondCustomerCart.id);

    await cartRepository.save(firstCustomerCart);
    await expect(cartRepository.save(secondCustomerCart)).rejects.toThrow(
      ActiveCartAlreadyExistsError,
    );

    // Converting or replacing the first cart frees the partial unique index
    firstCustomerCart.addItem({
      branchId: 'branch-1',
      branchMenuItemId: 'bmi-1',
      quantity: 1,
    });
    firstCustomerCart.markAsConverted(`order-${randomUUID()}`);
    await cartRepository.update(firstCustomerCart);

    await cartRepository.save(secondCustomerCart);
    const active = await cartRepository.findActiveByOwner({
      type: CartOwnerType.CUSTOMER,
      customerId,
    });
    expect(active?.id).toBe(secondCustomerCart.id);

    // Same enforcement for GUEST
    const guestId = `guest-${randomUUID()}`;
    const firstGuestCart = Cart.create({
      owner: { type: CartOwnerType.GUEST, guestId },
    });
    const secondGuestCart = Cart.create({
      owner: { type: CartOwnerType.GUEST, guestId },
    });
    registerCartCleanup(firstGuestCart.id);
    registerCartCleanup(secondGuestCart.id);

    await cartRepository.save(firstGuestCart);
    await expect(cartRepository.save(secondGuestCart)).rejects.toThrow(
      ActiveCartAlreadyExistsError,
    );
  });

  it('enforces PostgreSQL CHECK constraints for owner consistency and positive item quantity', async () => {
    const cartId = randomUUID();
    registerCartCleanup(cartId);

    await expect(
      prisma.$executeRaw`
        INSERT INTO "Cart" ("id", "ownerType", "customerId", "guestId", "status")
        VALUES (${cartId}, 'CUSTOMER', 'c-1', 'g-1', 'ACTIVE')
      `,
    ).rejects.toThrow();

    const validCart = Cart.create({
      owner: { type: CartOwnerType.GUEST, guestId: `g-${randomUUID()}` },
    });
    registerCartCleanup(validCart.id);
    await cartRepository.save(validCart);

    await expect(
      prisma.$executeRaw`
        INSERT INTO "CartItem" ("id", "cartId", "branchMenuItemId", "quantity", "updatedAt")
        VALUES (${randomUUID()}, ${validCart.id}, 'bmi-1', 0, NOW())
      `,
    ).rejects.toThrow();
  });

  it('rolls back all changes on unitOfWork failure and handles concurrent active-cart creation safely', async () => {
    const guestId = `guest-${randomUUID()}`;
    const sessionId = randomUUID();
    const tokenHash = `th-${randomUUID()}`;
    const cart = Cart.create({
      owner: { type: CartOwnerType.GUEST, guestId },
    });
    const cartId = cart.id;
    registerGuestSessionCleanup(sessionId);
    registerCartCleanup(cartId);

    await expect(
      unitOfWork.execute(async (ctx) => {
        await ctx.guestCartSessionRepository.create({
          id: sessionId,
          guestId,
          tokenHash,
          csrfTokenHash: `ch-${randomUUID()}`,
          expiresAt: new Date(Date.now() + 60_000),
          createdAt: new Date(),
        });

        await ctx.cartRepository.save(cart);

        throw new Error('Simulated failure after writes');
      }),
    ).rejects.toThrow('Simulated failure after writes');

    expect(
      await guestSessionRepository.findByTokenHash(tokenHash),
    ).toBeNull();
    expect(await cartRepository.findById(cartId)).toBeNull();

    // Concurrent creation for same customer: UoW retry on ActiveCartAlreadyExistsError
    const customerId = `cust-race-${randomUUID()}`;
    const createdIds: string[] = [];

    await Promise.all([
      unitOfWork.execute(async (ctx) => {
        const existing = await ctx.cartRepository.findActiveByOwner({
          type: CartOwnerType.CUSTOMER,
          customerId,
        });
        if (existing) {
          existing.addItem({
            branchId: 'branch-1',
            branchMenuItemId: 'bmi-a',
            quantity: 1,
          });
          await ctx.cartRepository.update(existing);
          return;
        }
        const c = Cart.create({
          owner: { type: CartOwnerType.CUSTOMER, customerId },
        });
        createdIds.push(c.id);
        registerCartCleanup(c.id);
        c.addItem({
          branchId: 'branch-1',
          branchMenuItemId: 'bmi-a',
          quantity: 1,
        });
        await ctx.cartRepository.save(c);
      }),
      unitOfWork.execute(async (ctx) => {
        const existing = await ctx.cartRepository.findActiveByOwner({
          type: CartOwnerType.CUSTOMER,
          customerId,
        });
        if (existing) {
          existing.addItem({
            branchId: 'branch-1',
            branchMenuItemId: 'bmi-b',
            quantity: 2,
          });
          await ctx.cartRepository.update(existing);
          return;
        }
        const c = Cart.create({
          owner: { type: CartOwnerType.CUSTOMER, customerId },
        });
        createdIds.push(c.id);
        registerCartCleanup(c.id);
        c.addItem({
          branchId: 'branch-1',
          branchMenuItemId: 'bmi-b',
          quantity: 2,
        });
        await ctx.cartRepository.save(c);
      }),
    ]);

    const finalCart = await cartRepository.findActiveByOwner({
      type: CartOwnerType.CUSTOMER,
      customerId,
    });
    expect(finalCart).not.toBeNull();
    expect(finalCart?.status).toBe(CartStatus.ACTIVE);
    expect(finalCart?.items).toHaveLength(2);
  });

  it('reads BranchMenuItem offering details and effective price via PublicBranchMenuItemLookup', async () => {
    const { organization, branch } =
      await menuContext.factories.fixture.create();

    const menuItem = await menuContext.factories.item.create({
      organizationId: organization.id,
      nameFa: 'چلوکباب',
      basePrice: 280_000n,
      status: 'ACTIVE',
    });

    const bmiWithOverride = await menuContext.factories.branchMenuItem.create({
      organizationId: organization.id,
      branchId: branch.id,
      menuItemId: menuItem.id,
      priceOverride: 310_000n,
      status: 'ACTIVE',
      availability: 'AVAILABLE',
    });

    const found = await menuLookup.findById(bmiWithOverride.id);
    expect(found).not.toBeNull();
    expect(found?.effectivePriceInToman).toBe(310_000);
    expect(found?.organizationStatus).toBe('ACTIVE');
    expect(found?.branchStatus).toBe('ACTIVE');
    expect(found?.branchMenuItemStatus).toBe('ACTIVE');
    expect(found?.menuItemStatus).toBe('ACTIVE');
    expect(found?.availability).toBe('AVAILABLE');

    const branchSummary = await menuLookup.findBranchSummary(branch.id);
    expect(branchSummary?.branchId).toBe(branch.id);
    expect(branchSummary?.organizationId).toBe(organization.id);
  });
});
