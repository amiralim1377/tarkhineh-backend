import { describe, expect, it, vi } from 'vitest';
import type { Clock } from '../../../../../shared/application/ports/clock.port.js';
import type { LoggerPort } from '../../../../../shared/application/ports/logger.port.js';
import { Cart } from '../../../domain/entities/cart.js';
import { CartOwnerType } from '../../../domain/enums/cart-owner-type.enum.js';
import { CartStatus } from '../../../domain/enums/cart-status.enum.js';
import { CartBranchConflictResolutionRequiredError } from '../../errors/cart-branch-conflict-resolution-required.error.js';
import type { CartMenuReadPort } from '../../ports/cart-menu-read.port.js';
import type { CartPricingPort } from '../../ports/cart-pricing.port.js';
import type { CartUnitOfWork } from '../../ports/cart-unit-of-work.port.js';
import type { CartRepository } from '../../ports/cart.repository.port.js';
import type { GuestCartSessionRepository } from '../../ports/guest-cart-session.repository.port.js';
import { CartReadModelAssembler } from '../../services/cart-read-model.assembler.js';
import { GuestCartTransferService } from '../../services/guest-cart-transfer.service.js';
import { ClaimGuestCartCommand } from '../claim-guest-cart/claim-guest-cart.command.js';
import { ClaimGuestCartHandler } from '../claim-guest-cart/claim-guest-cart.handler.js';
import { ReplaceCartCommand } from '../replace-cart/replace-cart.command.js';
import { ReplaceCartHandler } from '../replace-cart/replace-cart.handler.js';

describe('Guest Cart Claim, Merge, and Replace Handlers', () => {
  const now = new Date('2026-12-08T12:00:00.000Z');
  const clock: Clock = { now: () => now };
  const logger: LoggerPort = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };

  function createHarness() {
    const cartRepository: CartRepository = {
      findById: vi.fn(),
      findActiveByOwner: vi.fn(),
      save: vi.fn(),
      update: vi.fn().mockResolvedValue(undefined),
      findCartsEligibleForAbandonment: vi.fn().mockResolvedValue([]),
      findCartsEligibleForExpiration: vi.fn().mockResolvedValue([]),
    };
    const guestCartSessionRepository: GuestCartSessionRepository = {
      findByTokenHash: vi.fn(),
      create: vi.fn(),
      touchLastUsed: vi.fn(),
      revoke: vi.fn().mockResolvedValue(undefined),
      revokeByGuestId: vi.fn(),
    };
    const unitOfWork: CartUnitOfWork = {
      execute: async (op) => op({ cartRepository, guestCartSessionRepository }),
    };
    const menuReadPort: CartMenuReadPort = {
      findOfferingById: vi.fn(),
      findOfferingsByIds: vi.fn().mockResolvedValue(new Map()),
      findBranchSummary: vi.fn().mockResolvedValue(null),
    };
    const pricingPort: CartPricingPort = {
      createEmptyPricing: vi.fn().mockReturnValue({
        summary: {
          quoteId: 'quote-empty',
          currency: 'TOMAN',
          fulfillmentType: 'UNSPECIFIED',
          isPolicyConfigured: false,
          isPreliminaryEstimate: true,
          subtotalInToman: 0,
          chargesTotalInToman: 0,
          taxInToman: 0,
          totalInToman: 0,
          charges: [],
          tax: {
            rateBasisPoints: 0,
            basis: 'ITEMS_SUBTOTAL',
            roundingMode: 'HALF_UP',
            taxableAmountInToman: 0,
            taxAmountInToman: 0,
          },
        },
        linesByBranchMenuItemId: new Map(),
      }),
      calculateCartPricing: vi.fn().mockResolvedValue({
        summary: {
          quoteId: 'quote-1',
          currency: 'TOMAN',
          fulfillmentType: 'UNSPECIFIED',
          isPolicyConfigured: false,
          isPreliminaryEstimate: true,
          subtotalInToman: 0,
          chargesTotalInToman: 0,
          taxInToman: 0,
          totalInToman: 0,
          charges: [],
          tax: {
            rateBasisPoints: 0,
            basis: 'ITEMS_SUBTOTAL',
            roundingMode: 'HALF_UP',
            taxableAmountInToman: 0,
            taxAmountInToman: 0,
          },
        },
        linesByBranchMenuItemId: new Map(),
      }),
    };
    const assembler = new CartReadModelAssembler(menuReadPort, pricingPort);
    const guestCartTransferService = new GuestCartTransferService();

    return {
      cartRepository,
      guestCartSessionRepository,
      claimHandler: new ClaimGuestCartHandler(
        unitOfWork,
        clock,
        logger,
        assembler,
        guestCartTransferService,
      ),
      replaceHandler: new ReplaceCartHandler(
        unitOfWork,
        clock,
        logger,
        assembler,
      ),
    };
  }

  it('Scenario A: claims guest cart when customer has no active cart and revokes guest session', async () => {
    const { claimHandler, cartRepository, guestCartSessionRepository } =
      createHarness();

    const guestCart = Cart.create({
      owner: { type: CartOwnerType.GUEST, guestId: 'guest-1' },
    });
    guestCart.addItem({
      branchId: 'branch-vanak',
      branchMenuItemId: 'bmi-1',
      quantity: 2,
    });

    vi.mocked(cartRepository.findActiveByOwner).mockImplementation(
      async (owner) => (owner.type === 'GUEST' ? guestCart : null),
    );

    const result = await claimHandler.execute(
      new ClaimGuestCartCommand({
        customerId: 'customer-1',
        guestId: 'guest-1',
        guestSessionId: 'session-1',
      }),
    );

    expect(result.outcome).toBe('CLAIMED');
    expect(result.cart.id).toBe(guestCart.id);
    expect(result.cart.ownerType).toBe('CUSTOMER');
    expect(guestCart.isOwnedByCustomer('customer-1')).toBe(true);
    expect(guestCartSessionRepository.revoke).toHaveBeenCalledWith(
      'session-1',
      'CLAIMED',
      now,
    );
  });

  it('Scenario B: merges same-branch guest cart into customer cart and marks guest cart MERGED', async () => {
    const { claimHandler, cartRepository, guestCartSessionRepository } =
      createHarness();

    const customerCart = Cart.create({
      owner: { type: CartOwnerType.CUSTOMER, customerId: 'customer-1' },
    });
    customerCart.addItem({
      branchId: 'branch-vanak',
      branchMenuItemId: 'bmi-1',
      quantity: 2,
    });

    const guestCart = Cart.create({
      owner: { type: CartOwnerType.GUEST, guestId: 'guest-1' },
    });
    guestCart.addItem({
      branchId: 'branch-vanak',
      branchMenuItemId: 'bmi-1',
      quantity: 3,
    });
    guestCart.addItem({
      branchId: 'branch-vanak',
      branchMenuItemId: 'bmi-2',
      quantity: 1,
    });

    vi.mocked(cartRepository.findActiveByOwner).mockImplementation(
      async (owner) => (owner.type === 'CUSTOMER' ? customerCart : guestCart),
    );

    const result = await claimHandler.execute(
      new ClaimGuestCartCommand({
        customerId: 'customer-1',
        guestId: 'guest-1',
        guestSessionId: 'session-1',
      }),
    );

    expect(result.outcome).toBe('MERGED');
    expect(result.cart.id).toBe(customerCart.id);
    expect(customerCart.items).toHaveLength(2);
    expect(
      customerCart.items.find((i) => i.branchMenuItemId === 'bmi-1')?.quantity,
    ).toBe(5);
    expect(guestCart.status).toBe(CartStatus.MERGED);
    expect(guestCart.mergedIntoCartId).toBe(customerCart.id);
    expect(guestCartSessionRepository.revoke).toHaveBeenCalledWith(
      'session-1',
      'MERGED',
      now,
    );
  });

  it('Scenario C: rejects different-branch carts without modifying either cart or revoking guest session', async () => {
    const { claimHandler, cartRepository, guestCartSessionRepository } =
      createHarness();

    const customerCart = Cart.create({
      owner: { type: CartOwnerType.CUSTOMER, customerId: 'customer-1' },
    });
    customerCart.addItem({
      branchId: 'branch-vanak',
      branchMenuItemId: 'bmi-1',
      quantity: 1,
    });

    const guestCart = Cart.create({
      owner: { type: CartOwnerType.GUEST, guestId: 'guest-1' },
    });
    guestCart.addItem({
      branchId: 'branch-ekbatan',
      branchMenuItemId: 'bmi-2',
      quantity: 2,
    });

    vi.mocked(cartRepository.findActiveByOwner).mockImplementation(
      async (owner) => (owner.type === 'CUSTOMER' ? customerCart : guestCart),
    );

    await expect(
      claimHandler.execute(
        new ClaimGuestCartCommand({
          customerId: 'customer-1',
          guestId: 'guest-1',
          guestSessionId: 'session-1',
        }),
      ),
    ).rejects.toThrow(CartBranchConflictResolutionRequiredError);

    expect(cartRepository.update).not.toHaveBeenCalled();
    expect(guestCartSessionRepository.revoke).not.toHaveBeenCalled();
  });

  it('Scenario C resolution: KEEP_CUSTOMER marks guest cart REPLACED and USE_GUEST marks customer cart REPLACED before claiming', async () => {
    const { replaceHandler, cartRepository, guestCartSessionRepository } =
      createHarness();

    const customerCart = Cart.create({
      owner: { type: CartOwnerType.CUSTOMER, customerId: 'customer-1' },
    });
    customerCart.addItem({
      branchId: 'branch-vanak',
      branchMenuItemId: 'bmi-1',
      quantity: 1,
    });

    const guestCart = Cart.create({
      owner: { type: CartOwnerType.GUEST, guestId: 'guest-1' },
    });
    guestCart.addItem({
      branchId: 'branch-ekbatan',
      branchMenuItemId: 'bmi-2',
      quantity: 2,
    });

    vi.mocked(cartRepository.findActiveByOwner).mockImplementation(
      async (owner) => (owner.type === 'CUSTOMER' ? customerCart : guestCart),
    );

    const replaceResult = await replaceHandler.execute(
      new ReplaceCartCommand({
        customerId: 'customer-1',
        guestId: 'guest-1',
        guestSessionId: 'session-1',
        strategy: 'USE_GUEST',
      }),
    );

    expect(replaceResult.outcome).toBe('REPLACED_WITH_GUEST');
    expect(replaceResult.cart.id).toBe(guestCart.id);
    expect(customerCart.status).toBe(CartStatus.REPLACED);
    expect(customerCart.replacedByCartId).toBe(guestCart.id);
    expect(guestCart.isOwnedByCustomer('customer-1')).toBe(true);
    expect(vi.mocked(cartRepository.update).mock.calls[0][0]).toBe(
      customerCart,
    );
    expect(vi.mocked(cartRepository.update).mock.calls[1][0]).toBe(guestCart);
    expect(guestCartSessionRepository.revoke).toHaveBeenCalledWith(
      'session-1',
      'REPLACED',
      now,
    );
  });
});
