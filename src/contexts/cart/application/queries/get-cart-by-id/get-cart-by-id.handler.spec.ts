import { describe, expect, it, vi } from 'vitest';
import { Cart } from '../../../domain/entities/cart.js';
import { CartOwnerType } from '../../../domain/enums/cart-owner-type.enum.js';
import { CartOwnerMismatchDomainError } from '../../../domain/errors/cart-owner-mismatch.error.js';
import { CartNotFoundError } from '../../errors/cart-not-found.error.js';
import type { CartMenuReadPort } from '../../ports/cart-menu-read.port.js';
import type { CartPricingPort } from '../../ports/cart-pricing.port.js';
import type { CartRepository } from '../../ports/cart.repository.port.js';
import { CartReadModelAssembler } from '../../services/cart-read-model.assembler.js';
import { GetCartByIdHandler } from './get-cart-by-id.handler.js';
import { GetCartByIdQuery } from './get-cart-by-id.query.js';

describe('GetCartByIdHandler', () => {
  const menuReadPort: CartMenuReadPort = {
    findOfferingById: vi.fn(),
    findOfferingsByIds: vi.fn().mockResolvedValue(new Map()),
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
      linesByBranchMenuItemId: new Map(),
    }),
  };

  function createSut(cart: Cart | null) {
    const cartRepository: CartRepository = {
      findById: vi.fn().mockResolvedValue(cart),
      findActiveByOwner: vi.fn(),
      save: vi.fn(),
      update: vi.fn(),
      findCartsEligibleForAbandonment: vi.fn().mockResolvedValue([]),
      findCartsEligibleForExpiration: vi.fn().mockResolvedValue([]),
    };

    const handler = new GetCartByIdHandler(
      cartRepository,
      new CartReadModelAssembler(menuReadPort, pricingPort),
    );

    return { handler };
  }

  it('throws CartNotFoundError when cart does not exist', async () => {
    const { handler } = createSut(null);

    await expect(
      handler.execute(
        new GetCartByIdQuery({
          cartId: 'missing',
          actor: { type: 'CUSTOMER', customerId: 'customer-1' },
        }),
      ),
    ).rejects.toThrow(CartNotFoundError);
  });

  it('throws CartOwnerMismatchDomainError when another customer or guest accesses the cart', async () => {
    const cart = Cart.create({
      owner: { type: CartOwnerType.CUSTOMER, customerId: 'customer-1' },
    });
    const { handler } = createSut(cart);

    await expect(
      handler.execute(
        new GetCartByIdQuery({
          cartId: cart.id,
          actor: { type: 'CUSTOMER', customerId: 'customer-2' },
        }),
      ),
    ).rejects.toThrow(CartOwnerMismatchDomainError);

    await expect(
      handler.execute(
        new GetCartByIdQuery({
          cartId: cart.id,
          actor: { type: 'GUEST', guestId: 'guest-1', sessionId: 's-1' },
        }),
      ),
    ).rejects.toThrow(CartOwnerMismatchDomainError);
  });

  it('returns assembled cart read model for the owning actor', async () => {
    const cart = Cart.create({
      owner: { type: CartOwnerType.CUSTOMER, customerId: 'customer-1' },
    });
    const { handler } = createSut(cart);

    const result = await handler.execute(
      new GetCartByIdQuery({
        cartId: cart.id,
        actor: { type: 'CUSTOMER', customerId: 'customer-1' },
      }),
    );

    expect(result.id).toBe(cart.id);
    expect(result.ownerType).toBe('CUSTOMER');
  });
});
