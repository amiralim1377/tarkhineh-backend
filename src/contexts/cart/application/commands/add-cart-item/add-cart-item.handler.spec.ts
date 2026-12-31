import { describe, expect, it, vi } from 'vitest';
import type { Clock } from '../../../../../shared/application/ports/clock.port.js';
import type { LoggerPort } from '../../../../../shared/application/ports/logger.port.js';
import type { SecureTokenFactory } from '../../../../../shared/application/ports/secure-token-factory.port.js';
import { Cart } from '../../../domain/entities/cart.js';
import { CartOwnerType } from '../../../domain/enums/cart-owner-type.enum.js';
import { CartBranchMismatchDomainError } from '../../../domain/errors/cart-branch-mismatch.error.js';
import { CartMenuItemNotAvailableError } from '../../errors/cart-menu-item-not-available.error.js';
import type {
  CartMenuOffering,
  CartMenuReadPort,
} from '../../ports/cart-menu-read.port.js';
import type { CartPricingPort } from '../../ports/cart-pricing.port.js';
import type {
  CartUnitOfWork,
  CartUnitOfWorkContext,
} from '../../ports/cart-unit-of-work.port.js';
import type { CartRepository } from '../../ports/cart.repository.port.js';
import type { GuestCartSessionRepository } from '../../ports/guest-cart-session.repository.port.js';
import { CartReadModelAssembler } from '../../services/cart-read-model.assembler.js';
import { GuestCartSessionAuthenticator } from '../../services/guest-cart-session-authenticator.service.js';
import { AddCartItemCommand } from './add-cart-item.command.js';
import { AddCartItemHandler } from './add-cart-item.handler.js';

function createOffering(
  overrides: Partial<CartMenuOffering> = {},
): CartMenuOffering {
  return {
    branchMenuItemId: 'bmi-1',
    menuItemId: 'mi-1',
    organizationId: 'org-1',
    branchId: 'branch-1',
    isOrderable: true,
    unavailableReason: null,
    nameFa: 'کباب',
    nameEn: 'Kebab',
    imageId: null,
    ...overrides,
  };
}

describe('AddCartItemHandler', () => {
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
      findActiveByOwner: vi.fn().mockResolvedValue(null),
      save: vi.fn().mockResolvedValue(undefined),
      update: vi.fn().mockResolvedValue(undefined),
      findCartsEligibleForAbandonment: vi.fn().mockResolvedValue([]),
      findCartsEligibleForExpiration: vi.fn().mockResolvedValue([]),
    };

    const guestCartSessionRepository: GuestCartSessionRepository = {
      findByTokenHash: vi.fn(),
      create: vi.fn().mockResolvedValue(undefined),
      touchLastUsed: vi.fn().mockResolvedValue(undefined),
      revoke: vi.fn(),
      revokeByGuestId: vi.fn(),
    };

    const unitOfWork: CartUnitOfWork = {
      execute: async (op) =>
        op({
          cartRepository,
          guestCartSessionRepository,
        } satisfies CartUnitOfWorkContext),
    };

    const menuReadPort: CartMenuReadPort = {
      findOfferingById: vi.fn().mockResolvedValue(createOffering()),
      findOfferingsByIds: vi
        .fn()
        .mockResolvedValue(new Map([['bmi-1', createOffering()]])),
      findBranchSummary: vi.fn().mockResolvedValue({
        branchId: 'branch-1',
        organizationId: 'org-1',
        nameFa: 'ونک',
        nameEn: 'Vanak',
        isOrganizationActive: true,
        isBranchActive: true,
      }),
    };

    const tokenFactory: SecureTokenFactory = {
      create: vi
        .fn()
        .mockReturnValueOnce({ rawToken: 'S'.repeat(43), tokenHash: 'hash-s' })
        .mockReturnValueOnce({ rawToken: 'C'.repeat(43), tokenHash: 'hash-c' }),
      hash: vi.fn((raw) => `hash:${raw}`),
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
          isPolicyConfigured: true,
          isPreliminaryEstimate: true,
          subtotalInToman: 600_000,
          chargesTotalInToman: 0,
          taxInToman: 0,
          totalInToman: 600_000,
          charges: [],
          tax: {
            rateBasisPoints: 0,
            basis: 'ITEMS_SUBTOTAL',
            roundingMode: 'HALF_UP',
            taxableAmountInToman: 600_000,
            taxAmountInToman: 0,
          },
        },
        linesByBranchMenuItemId: new Map([
          [
            'bmi-1',
            {
              menuItemId: 'mi-1',
              unitPriceInToman: 300_000,
              lineTotalInToman: 600_000,
              isOrderable: true,
              includedInSubtotal: true,
              unavailableReason: null,
            },
          ],
        ]),
      }),
    };

    const assembler = new CartReadModelAssembler(menuReadPort, pricingPort);
    const authenticator = new GuestCartSessionAuthenticator(
      guestCartSessionRepository,
      tokenFactory,
      { ttlSeconds: 604800 },
      clock,
    );

    const handler = new AddCartItemHandler(
      unitOfWork,
      menuReadPort,
      clock,
      logger,
      assembler,
      authenticator,
    );

    return {
      handler,
      cartRepository,
      guestCartSessionRepository,
      menuReadPort,
    };
  }

  it('creates a guest session and persistent cart when a NEW_GUEST adds an item', async () => {
    const { handler, cartRepository, guestCartSessionRepository } =
      createHarness();

    const result = await handler.execute(
      new AddCartItemCommand({
        actor: { type: 'NEW_GUEST' },
        branchMenuItemId: 'bmi-1',
        quantity: 2,
      }),
    );

    expect(guestCartSessionRepository.create).toHaveBeenCalledTimes(1);
    expect(cartRepository.save).toHaveBeenCalledTimes(1);
    expect(result.issuedGuestSession?.rawSessionToken).toBe('S'.repeat(43));
    expect(result.issuedGuestSession?.rawCsrfToken).toBe('C'.repeat(43));
    expect(result.cart.ownerType).toBe('GUEST');
    expect(result.cart.branchId).toBe('branch-1');
    expect(result.cart.subtotalInToman).toBe(600_000);
  });

  it('rejects unavailable items before persisting anything', async () => {
    const { handler, menuReadPort, cartRepository } = createHarness();
    vi.mocked(menuReadPort.findOfferingById).mockResolvedValue(
      createOffering({
        isOrderable: false,
        unavailableReason: 'ITEM_UNAVAILABLE',
      }),
    );

    await expect(
      handler.execute(
        new AddCartItemCommand({
          actor: { type: 'CUSTOMER', customerId: 'customer-1' },
          branchMenuItemId: 'bmi-1',
          quantity: 1,
        }),
      ),
    ).rejects.toThrow(CartMenuItemNotAvailableError);

    expect(cartRepository.save).not.toHaveBeenCalled();
    expect(cartRepository.update).not.toHaveBeenCalled();
  });

  it('rejects adding an item from a different branch to an existing customer cart', async () => {
    const { handler, cartRepository, menuReadPort } = createHarness();
    const existingCart = Cart.create({
      owner: { type: CartOwnerType.CUSTOMER, customerId: 'customer-1' },
    });
    existingCart.addItem({
      branchId: 'branch-1',
      branchMenuItemId: 'bmi-1',
      quantity: 1,
    });

    vi.mocked(cartRepository.findActiveByOwner).mockResolvedValue(existingCart);
    vi.mocked(menuReadPort.findOfferingById).mockResolvedValue(
      createOffering({ branchMenuItemId: 'bmi-2', branchId: 'branch-2' }),
    );

    await expect(
      handler.execute(
        new AddCartItemCommand({
          actor: { type: 'CUSTOMER', customerId: 'customer-1' },
          branchMenuItemId: 'bmi-2',
          quantity: 1,
        }),
      ),
    ).rejects.toThrow(CartBranchMismatchDomainError);

    expect(cartRepository.update).not.toHaveBeenCalled();
  });
});
