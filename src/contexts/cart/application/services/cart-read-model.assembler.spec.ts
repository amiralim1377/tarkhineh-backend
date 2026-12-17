import { describe, expect, it, vi } from 'vitest';
import { Cart } from '../../domain/entities/cart.js';
import { CartOwnerType } from '../../domain/enums/cart-owner-type.enum.js';
import { CartMenuItemNotAvailableError } from '../errors/cart-menu-item-not-available.error.js';
import { CartMenuItemNotFoundError } from '../errors/cart-menu-item-not-found.error.js';
import { CartMenuItemNotOrderableError } from '../errors/cart-menu-item-not-orderable.error.js';
import type {
  CartMenuOffering,
  CartMenuReadPort,
} from '../ports/cart-menu-read.port.js';
import type {
  CartPricingPort,
  CartPricingSnapshot,
} from '../ports/cart-pricing.port.js';
import { CartReadModelAssembler } from './cart-read-model.assembler.js';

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
    nameFa: 'چلو کباب',
    nameEn: 'Chelo Kebab',
    imageId: 'img-1',
    ...overrides,
  };
}

function createEmptyPricingSnapshot(): CartPricingSnapshot {
  return {
    summary: {
      quoteId: 'quote-empty',
      currency: 'TOMAN',
      fulfillmentType: 'UNSPECIFIED',
      isPolicyConfigured: false,
      isPreliminaryEstimate: true,
      subtotalInToman: 0,
      lineDiscountsTotalInToman: 0,
      orderDiscountsTotalInToman: 0,
      discountsTotalInToman: 0,
      discountedSubtotalInToman: 0,
      appliedPromotions: [],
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
  };
}

describe('CartReadModelAssembler', () => {
  const menuReadPort: CartMenuReadPort = {
    findOfferingById: vi.fn(),
    findOfferingsByIds: vi.fn(),
    findBranchSummary: vi.fn(),
  };

  const pricingPort: CartPricingPort = {
    createEmptyPricing: vi.fn(() => createEmptyPricingSnapshot()),
    calculateCartPricing: vi.fn(),
  };

  it('validates orderable offerings and rejects invalid, inactive, or unavailable ones', () => {
    const assembler = new CartReadModelAssembler(menuReadPort, pricingPort);

    expect(() => assembler.assertOfferingCanBeOrdered(null, 'bmi-1')).toThrow(
      CartMenuItemNotFoundError,
    );

    expect(() =>
      assembler.assertOfferingCanBeOrdered(createOffering(), 'bmi-1', 'branch-2'),
    ).toThrow(CartMenuItemNotFoundError);

    expect(() =>
      assembler.assertOfferingCanBeOrdered(
        createOffering({
          isOrderable: false,
          unavailableReason: 'ORGANIZATION_INACTIVE',
        }),
        'bmi-1',
      ),
    ).toThrow(CartMenuItemNotOrderableError);

    expect(() =>
      assembler.assertOfferingCanBeOrdered(
        createOffering({
          isOrderable: false,
          unavailableReason: 'BRANCH_INACTIVE',
        }),
        'bmi-1',
      ),
    ).toThrow(CartMenuItemNotOrderableError);

    expect(() =>
      assembler.assertOfferingCanBeOrdered(
        createOffering({
          isOrderable: false,
          unavailableReason: 'BRANCH_MENU_ITEM_INACTIVE',
        }),
        'bmi-1',
      ),
    ).toThrow(CartMenuItemNotOrderableError);

    expect(() =>
      assembler.assertOfferingCanBeOrdered(
        createOffering({
          isOrderable: false,
          unavailableReason: 'MENU_ITEM_INACTIVE',
        }),
        'bmi-1',
      ),
    ).toThrow(CartMenuItemNotOrderableError);

    expect(() =>
      assembler.assertOfferingCanBeOrdered(
        createOffering({
          isOrderable: false,
          unavailableReason: 'ITEM_UNAVAILABLE',
        }),
        'bmi-1',
      ),
    ).toThrow(CartMenuItemNotAvailableError);

    const valid = createOffering();
    expect(
      assembler.assertOfferingCanBeOrdered(valid, 'bmi-1', 'branch-1'),
    ).toBe(valid);
  });

  it('keeps unavailable items in cart read model and composes pricing from CartPricingPort', async () => {
    const cart = Cart.create({
      owner: { type: CartOwnerType.CUSTOMER, customerId: 'customer-1' },
    });
    cart.addItem({
      branchId: 'branch-1',
      branchMenuItemId: 'bmi-1',
      quantity: 2,
    });
    cart.addItem({
      branchId: 'branch-1',
      branchMenuItemId: 'bmi-2',
      quantity: 3,
    });

    vi.mocked(menuReadPort.findOfferingsByIds).mockResolvedValue(
      new Map([
        ['bmi-1', createOffering({ branchMenuItemId: 'bmi-1' })],
        [
          'bmi-2',
          createOffering({
            branchMenuItemId: 'bmi-2',
            menuItemId: 'mi-2',
            isOrderable: false,
            unavailableReason: 'ITEM_UNAVAILABLE',
          }),
        ],
      ]),
    );
    vi.mocked(menuReadPort.findBranchSummary).mockResolvedValue({
      branchId: 'branch-1',
      organizationId: 'org-1',
      nameFa: 'شعبه ونک',
      nameEn: 'Vanak',
      isOrganizationActive: true,
      isBranchActive: true,
    });
    vi.mocked(pricingPort.calculateCartPricing).mockResolvedValue({
      summary: {
        quoteId: 'quote-1',
        currency: 'TOMAN',
        fulfillmentType: 'UNSPECIFIED',
        isPolicyConfigured: false,
        isPreliminaryEstimate: true,
        subtotalInToman: 400_000,
        lineDiscountsTotalInToman: 0,
        orderDiscountsTotalInToman: 0,
        discountsTotalInToman: 0,
        discountedSubtotalInToman: 400_000,
        appliedPromotions: [],
        chargesTotalInToman: 0,
        taxInToman: 0,
        totalInToman: 400_000,
        charges: [],
        tax: {
          rateBasisPoints: 0,
          basis: 'ITEMS_SUBTOTAL',
          roundingMode: 'HALF_UP',
          taxableAmountInToman: 400_000,
          taxAmountInToman: 0,
        },
      },
      linesByBranchMenuItemId: new Map([
        [
          'bmi-1',
          {
            menuItemId: 'mi-1',
            unitPriceInToman: 200_000,
            lineTotalInToman: 400_000,
            discountTotalInToman: 0,
            discountedLineTotalInToman: 400_000,
            isOrderable: true,
            includedInSubtotal: true,
            unavailableReason: null,
          },
        ],
        [
          'bmi-2',
          {
            menuItemId: 'mi-2',
            unitPriceInToman: 100_000,
            lineTotalInToman: 300_000,
            discountTotalInToman: null,
            discountedLineTotalInToman: null,
            isOrderable: false,
            includedInSubtotal: false,
            unavailableReason: 'ITEM_UNAVAILABLE',
          },
        ],
      ]),
    });

    const assembler = new CartReadModelAssembler(menuReadPort, pricingPort);
    const readModel = await assembler.assemble(cart);

    expect(pricingPort.calculateCartPricing).toHaveBeenCalledWith({
      branchId: 'branch-1',
      cartId: cart.id,
      customerId: 'customer-1',
      items: [
        { branchMenuItemId: 'bmi-1', quantity: 2 },
        { branchMenuItemId: 'bmi-2', quantity: 3 },
      ],
    });
    expect(readModel.itemCount).toBe(2);
    expect(readModel.totalQuantity).toBe(5);
    expect(readModel.subtotalInToman).toBe(400_000);
    expect(readModel.pricing.totalInToman).toBe(400_000);
    expect(readModel.hasUnavailableItems).toBe(true);
    expect(readModel.unavailableItemsCount).toBe(1);
    expect(readModel.items[0].unitPriceInToman).toBe(200_000);
    expect(readModel.items[0].lineTotalInToman).toBe(400_000);
    expect(readModel.items[0].isOrderable).toBe(true);
    expect(readModel.items[0].unavailableReason).toBeNull();
    expect(readModel.items[1].unitPriceInToman).toBe(100_000);
    expect(readModel.items[1].lineTotalInToman).toBe(300_000);
    expect(readModel.items[1].isOrderable).toBe(false);
    expect(readModel.items[1].unavailableReason).toBe('ITEM_UNAVAILABLE');
    expect(readModel.branch).toEqual({
      id: 'branch-1',
      organizationId: 'org-1',
      nameFa: 'شعبه ونک',
      nameEn: 'Vanak',
      isActive: true,
    });
    expect(readModel.pricing.fulfillmentType).toBe('UNSPECIFIED');
    expect(readModel.pricing.isPolicyConfigured).toBe(false);
    expect(readModel.pricing.isPreliminaryEstimate).toBe(true);
  });

  it('uses Pricing as single authority for orderability and branch activity even if Menu display snapshot is older', async () => {
    const cart = Cart.create({
      owner: { type: CartOwnerType.CUSTOMER, customerId: 'customer-1' },
    });
    cart.addItem({
      branchId: 'branch-1',
      branchMenuItemId: 'bmi-1',
      quantity: 2,
    });

    vi.mocked(menuReadPort.findOfferingsByIds).mockResolvedValue(
      new Map([
        [
          'bmi-1',
          createOffering({
            branchMenuItemId: 'bmi-1',
            isOrderable: true,
            unavailableReason: null,
          }),
        ],
      ]),
    );
    vi.mocked(menuReadPort.findBranchSummary).mockResolvedValue({
      branchId: 'branch-1',
      organizationId: 'org-1',
      nameFa: 'شعبه ونک',
      nameEn: 'Vanak',
      isOrganizationActive: true,
      isBranchActive: true,
    });
    vi.mocked(pricingPort.calculateCartPricing).mockResolvedValue({
      summary: {
        quoteId: 'quote-2',
        currency: 'TOMAN',
        fulfillmentType: 'UNSPECIFIED',
        isPolicyConfigured: true,
        isPreliminaryEstimate: true,
        subtotalInToman: 0,
        lineDiscountsTotalInToman: 0,
        orderDiscountsTotalInToman: 0,
        discountsTotalInToman: 0,
        discountedSubtotalInToman: 0,
        appliedPromotions: [],
        chargesTotalInToman: 0,
        taxInToman: 0,
        totalInToman: 0,
        charges: [],
        tax: {
          rateBasisPoints: 900,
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
            menuItemId: 'mi-1',
            unitPriceInToman: 200_000,
            lineTotalInToman: 400_000,
            discountTotalInToman: null,
            discountedLineTotalInToman: null,
            isOrderable: false,
            includedInSubtotal: false,
            unavailableReason: 'BRANCH_INACTIVE',
          },
        ],
      ]),
    });

    const assembler = new CartReadModelAssembler(menuReadPort, pricingPort);
    const readModel = await assembler.assemble(cart);

    expect(readModel.subtotalInToman).toBe(0);
    expect(readModel.unavailableItemsCount).toBe(1);
    expect(readModel.hasUnavailableItems).toBe(true);
    expect(readModel.items[0].isOrderable).toBe(false);
    expect(readModel.items[0].unavailableReason).toBe('BRANCH_INACTIVE');
    expect(readModel.branch?.isActive).toBe(false);
  });
});
