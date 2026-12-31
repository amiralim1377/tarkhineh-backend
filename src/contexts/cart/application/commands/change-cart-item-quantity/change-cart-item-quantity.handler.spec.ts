import { describe, expect, it, vi } from 'vitest';
import type { Clock } from '../../../../../shared/application/ports/clock.port.js';
import { Cart } from '../../../domain/entities/cart.js';
import { CartOwnerType } from '../../../domain/enums/cart-owner-type.enum.js';
import { CartMenuItemNotAvailableError } from '../../errors/cart-menu-item-not-available.error.js';
import { GuestCartSessionInvalidError } from '../../errors/guest-cart-session-invalid.error.js';
import type {
  CartMenuOffering,
  CartMenuReadPort,
} from '../../ports/cart-menu-read.port.js';
import type { CartPricingPort } from '../../ports/cart-pricing.port.js';
import type { CartUnitOfWork } from '../../ports/cart-unit-of-work.port.js';
import type { CartRepository } from '../../ports/cart.repository.port.js';
import type { GuestCartSessionRepository } from '../../ports/guest-cart-session.repository.port.js';
import { CartReadModelAssembler } from '../../services/cart-read-model.assembler.js';
import { ChangeCartItemQuantityCommand } from './change-cart-item-quantity.command.js';
import { ChangeCartItemQuantityHandler } from './change-cart-item-quantity.handler.js';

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

describe('ChangeCartItemQuantityHandler', () => {
  const clock: Clock = { now: () => new Date('2026-12-08T12:00:00.000Z') };

  function createSut(offering: CartMenuOffering) {
    const cart = Cart.create({
      owner: { type: CartOwnerType.CUSTOMER, customerId: 'customer-1' },
    });
    const added = cart.addItem({
      branchId: 'branch-1',
      branchMenuItemId: 'bmi-1',
      quantity: 3,
    });

    const cartRepository: CartRepository = {
      findById: vi.fn(),
      findActiveByOwner: vi.fn().mockResolvedValue(cart),
      save: vi.fn(),
      update: vi.fn().mockResolvedValue(undefined),
      findCartsEligibleForAbandonment: vi.fn().mockResolvedValue([]),
      findCartsEligibleForExpiration: vi.fn().mockResolvedValue([]),
    };
    const guestCartSessionRepository: GuestCartSessionRepository = {
      findByTokenHash: vi.fn(),
      create: vi.fn(),
      touchLastUsed: vi.fn(),
      revoke: vi.fn(),
      revokeByGuestId: vi.fn(),
    };
    const unitOfWork: CartUnitOfWork = {
      execute: async (op) => op({ cartRepository, guestCartSessionRepository }),
    };
    const menuReadPort: CartMenuReadPort = {
      findOfferingById: vi.fn().mockResolvedValue(offering),
      findOfferingsByIds: vi
        .fn()
        .mockResolvedValue(new Map([['bmi-1', offering]])),
      findBranchSummary: vi.fn().mockResolvedValue(null),
    };

    const pricingPort: CartPricingPort = {
      createEmptyPricing: vi.fn(),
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
        linesByBranchMenuItemId: new Map([
          [
            'bmi-1',
            {
              menuItemId: offering.menuItemId,
              unitPriceInToman: 300_000,
              lineTotalInToman: 300_000,
              isOrderable: offering.isOrderable,
              includedInSubtotal: offering.isOrderable,
              unavailableReason: offering.unavailableReason,
            },
          ],
        ]),
      }),
    };

    const handler = new ChangeCartItemQuantityHandler(
      unitOfWork,
      menuReadPort,
      clock,
      new CartReadModelAssembler(menuReadPort, pricingPort),
    );

    return { handler, cart, itemId: added.id, cartRepository };
  }

  it('rejects NEW_GUEST actors', async () => {
    const { handler, itemId } = createSut(createOffering());

    await expect(
      handler.execute(
        new ChangeCartItemQuantityCommand({
          actor: { type: 'NEW_GUEST' },
          cartItemId: itemId,
          quantity: 2,
        }),
      ),
    ).rejects.toThrow(GuestCartSessionInvalidError);
  });

  it('allows decreasing quantity even when an item became unavailable', async () => {
    const { handler, itemId, cart } = createSut(
      createOffering({
        isOrderable: false,
        unavailableReason: 'ITEM_UNAVAILABLE',
      }),
    );

    const result = await handler.execute(
      new ChangeCartItemQuantityCommand({
        actor: { type: 'CUSTOMER', customerId: 'customer-1' },
        cartItemId: itemId,
        quantity: 1,
      }),
    );

    expect(cart.items[0].quantity).toBe(1);
    expect(result.items[0].isOrderable).toBe(false);
    expect(result.items[0].unavailableReason).toBe('ITEM_UNAVAILABLE');
  });

  it('rejects increasing quantity when an item became unavailable', async () => {
    const { handler, itemId, cartRepository } = createSut(
      createOffering({
        isOrderable: false,
        unavailableReason: 'ITEM_UNAVAILABLE',
      }),
    );

    await expect(
      handler.execute(
        new ChangeCartItemQuantityCommand({
          actor: { type: 'CUSTOMER', customerId: 'customer-1' },
          cartItemId: itemId,
          quantity: 5,
        }),
      ),
    ).rejects.toThrow(CartMenuItemNotAvailableError);

    expect(cartRepository.update).not.toHaveBeenCalled();
  });
});
