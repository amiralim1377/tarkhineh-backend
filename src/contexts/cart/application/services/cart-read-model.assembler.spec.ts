import { describe, expect, it, vi } from 'vitest';
import { Cart } from '../../domain/entities/cart.js';
import { CartMenuItemNotAvailableError } from '../errors/cart-menu-item-not-available.error.js';
import { CartMenuItemNotFoundError } from '../errors/cart-menu-item-not-found.error.js';
import { CartMenuItemNotOrderableError } from '../errors/cart-menu-item-not-orderable.error.js';
import type {
  CartMenuOffering,
  CartMenuReadPort,
} from '../ports/cart-menu-read.port.js';
import { CartReadModelAssembler } from './cart-read-model.assembler.js';

function createOffering(
  overrides: Partial<CartMenuOffering> = {},
): CartMenuOffering {
  return {
    branchMenuItemId: 'bmi-1',
    menuItemId: 'mi-1',
    organizationId: 'org-1',
    branchId: 'branch-1',
    isOrganizationActive: true,
    isBranchActive: true,
    isBranchMenuItemActive: true,
    isMenuItemActive: true,
    isAvailable: true,
    nameFa: 'چلو کباب',
    nameEn: 'Chelo Kebab',
    imageId: 'img-1',
    effectivePriceInToman: 250_000,
    ...overrides,
  };
}

describe('CartReadModelAssembler', () => {
  const menuReadPort: CartMenuReadPort = {
    findOfferingById: vi.fn(),
    findOfferingsByIds: vi.fn(),
    findBranchSummary: vi.fn(),
  };

  it('validates orderable offerings and rejects invalid, inactive, or unavailable ones', () => {
    const assembler = new CartReadModelAssembler(menuReadPort);

    expect(() => assembler.assertOrderableOffering(null, 'bmi-1')).toThrow(
      CartMenuItemNotFoundError,
    );

    expect(() =>
      assembler.assertOrderableOffering(createOffering(), 'bmi-1', 'branch-2'),
    ).toThrow(CartMenuItemNotFoundError);

    expect(() =>
      assembler.assertOrderableOffering(
        createOffering({ isOrganizationActive: false }),
        'bmi-1',
      ),
    ).toThrow(CartMenuItemNotOrderableError);

    expect(() =>
      assembler.assertOrderableOffering(
        createOffering({ isBranchActive: false }),
        'bmi-1',
      ),
    ).toThrow(CartMenuItemNotOrderableError);

    expect(() =>
      assembler.assertOrderableOffering(
        createOffering({ isBranchMenuItemActive: false }),
        'bmi-1',
      ),
    ).toThrow(CartMenuItemNotOrderableError);

    expect(() =>
      assembler.assertOrderableOffering(
        createOffering({ isMenuItemActive: false }),
        'bmi-1',
      ),
    ).toThrow(CartMenuItemNotOrderableError);

    expect(() =>
      assembler.assertOrderableOffering(
        createOffering({ isAvailable: false }),
        'bmi-1',
      ),
    ).toThrow(CartMenuItemNotAvailableError);

    const valid = createOffering();
    expect(assembler.assertOrderableOffering(valid, 'bmi-1', 'branch-1')).toBe(
      valid,
    );
  });

  it('keeps unavailable items in cart read model and calculates subtotal from orderable items only', async () => {
    const cart = Cart.create({
      owner: { type: 'CUSTOMER', customerId: 'customer-1' },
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
        ['bmi-1', createOffering({ branchMenuItemId: 'bmi-1', effectivePriceInToman: 200_000 })],
        [
          'bmi-2',
          createOffering({
            branchMenuItemId: 'bmi-2',
            menuItemId: 'mi-2',
            isAvailable: false,
            effectivePriceInToman: 100_000,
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

    const assembler = new CartReadModelAssembler(menuReadPort);
    const readModel = await assembler.assemble(cart);

    expect(readModel.itemCount).toBe(2);
    expect(readModel.totalQuantity).toBe(5);
    expect(readModel.subtotalInToman).toBe(400_000);
    expect(readModel.hasUnavailableItems).toBe(true);
    expect(readModel.unavailableItemsCount).toBe(1);
    expect(readModel.items[0].isOrderable).toBe(true);
    expect(readModel.items[0].unavailableReason).toBeNull();
    expect(readModel.items[1].isOrderable).toBe(false);
    expect(readModel.items[1].unavailableReason).toBe('ITEM_UNAVAILABLE');
    expect(readModel.branch).toEqual({
      id: 'branch-1',
      organizationId: 'org-1',
      nameFa: 'شعبه ونک',
      nameEn: 'Vanak',
      isActive: true,
    });
  });
});
