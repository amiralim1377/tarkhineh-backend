import { Inject, Injectable } from '@nestjs/common';
import type { Cart } from '../../domain/entities/cart.js';
import { CartStatus } from '../../domain/enums/cart-status.enum.js';
import { CartMenuItemNotAvailableError } from '../errors/cart-menu-item-not-available.error.js';
import { CartMenuItemNotFoundError } from '../errors/cart-menu-item-not-found.error.js';
import { CartMenuItemNotOrderableError } from '../errors/cart-menu-item-not-orderable.error.js';
import {
  CART_MENU_READ_PORT,
  type CartMenuOffering,
  type CartMenuReadPort,
} from '../ports/cart-menu-read.port.js';
import {
  CART_PRICING_PORT,
  type CartPricingPort,
} from '../ports/cart-pricing.port.js';
import type {
  CartBranchSummaryReadModel,
  CartItemReadModel,
  CartItemUnavailableReason,
  CartReadModel,
} from '../read-models/cart.read-model.js';

@Injectable()
export class CartReadModelAssembler {
  constructor(
    @Inject(CART_MENU_READ_PORT)
    private readonly menuReadPort: CartMenuReadPort,
    @Inject(CART_PRICING_PORT)
    private readonly pricingPort: CartPricingPort,
  ) {}

  createEmpty(ownerType: 'CUSTOMER' | 'GUEST'): CartReadModel {
    const emptyPricing = this.pricingPort.createEmptyPricing();

    return {
      id: null,
      ownerType,
      branchId: null,
      branch: null,
      status: CartStatus.ACTIVE,
      items: [],
      itemCount: 0,
      totalQuantity: 0,
      subtotalInToman: emptyPricing.summary.subtotalInToman,
      pricing: emptyPricing.summary,
      hasUnavailableItems: false,
      unavailableItemsCount: 0,
      createdAt: null,
      updatedAt: null,
      lastActivityAt: null,
    };
  }

  assertOfferingCanBeOrdered(
    offering: CartMenuOffering | null,
    branchMenuItemId: string,
    expectedBranchId?: string,
  ): CartMenuOffering {
    const normalizedItemId = branchMenuItemId.trim();
    const normalizedBranchId = expectedBranchId?.trim();

    if (
      !offering ||
      offering.branchMenuItemId !== normalizedItemId ||
      (normalizedBranchId !== undefined &&
        offering.branchId !== normalizedBranchId)
    ) {
      throw new CartMenuItemNotFoundError(branchMenuItemId);
    }

    if (!offering.isOrganizationActive) {
      throw new CartMenuItemNotOrderableError(
        branchMenuItemId,
        'ORGANIZATION_INACTIVE',
      );
    }

    if (!offering.isBranchActive) {
      throw new CartMenuItemNotOrderableError(
        branchMenuItemId,
        'BRANCH_INACTIVE',
      );
    }

    if (!offering.isBranchMenuItemActive) {
      throw new CartMenuItemNotOrderableError(
        branchMenuItemId,
        'BRANCH_MENU_ITEM_INACTIVE',
      );
    }

    if (!offering.isMenuItemActive) {
      throw new CartMenuItemNotOrderableError(
        branchMenuItemId,
        'MENU_ITEM_INACTIVE',
      );
    }

    if (!offering.isAvailable) {
      throw new CartMenuItemNotAvailableError(branchMenuItemId);
    }

    return offering;
  }

  async assemble(cart: Cart): Promise<CartReadModel> {
    const branchMenuItemIds = cart.items.map((item) => item.branchMenuItemId);

    const [offeringsById, branchSummary, pricingSnapshot] = await Promise.all([
      branchMenuItemIds.length > 0
        ? this.menuReadPort.findOfferingsByIds(branchMenuItemIds)
        : Promise.resolve(new Map<string, CartMenuOffering>()),
      cart.branchId !== null
        ? this.menuReadPort.findBranchSummary(cart.branchId)
        : Promise.resolve(null),
      this.pricingPort.calculateCartPricing({
        branchId: cart.branchId,
        cartId: cart.id,
        items: cart.items.map((item) => ({
          branchMenuItemId: item.branchMenuItemId,
          quantity: item.quantity,
        })),
      }),
    ]);

    let totalQuantity = 0;
    let unavailableItemsCount = 0;

    const items: CartItemReadModel[] = cart.items.map((item) => {
      const offering = offeringsById.get(item.branchMenuItemId);
      const unavailableReason = this.resolveUnavailableReason(offering);
      const isOrderable = unavailableReason === null;

      totalQuantity += item.quantity;

      if (!isOrderable) {
        unavailableItemsCount += 1;
      }

      const pricedLine = pricingSnapshot.linesByBranchMenuItemId.get(
        item.branchMenuItemId,
      );

      return {
        id: item.id,
        branchMenuItemId: item.branchMenuItemId,
        menuItemId: offering?.menuItemId ?? null,
        nameFa: offering?.nameFa ?? null,
        nameEn: offering?.nameEn ?? null,
        imageId: offering?.imageId ?? null,
        quantity: item.quantity,
        unitPriceInToman: pricedLine?.unitPriceInToman ?? null,
        lineTotalInToman: pricedLine?.lineTotalInToman ?? null,
        isOrderable,
        unavailableReason,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      };
    });

    const branch: CartBranchSummaryReadModel | null = branchSummary
      ? {
          id: branchSummary.branchId,
          organizationId: branchSummary.organizationId,
          nameFa: branchSummary.nameFa,
          nameEn: branchSummary.nameEn,
          isActive:
            branchSummary.isOrganizationActive && branchSummary.isBranchActive,
        }
      : null;

    return {
      id: cart.id,
      ownerType: cart.owner.type,
      branchId: cart.branchId,
      branch,
      status: cart.status,
      items,
      itemCount: items.length,
      totalQuantity,
      subtotalInToman: pricingSnapshot.summary.subtotalInToman,
      pricing: pricingSnapshot.summary,
      hasUnavailableItems: unavailableItemsCount > 0,
      unavailableItemsCount,
      createdAt: cart.createdAt,
      updatedAt: cart.updatedAt,
      lastActivityAt: cart.lastActivityAt,
    };
  }

  private resolveUnavailableReason(
    offering: CartMenuOffering | undefined,
  ): CartItemUnavailableReason | null {
    if (!offering) {
      return 'OFFERING_NOT_FOUND';
    }

    if (!offering.isOrganizationActive) {
      return 'ORGANIZATION_INACTIVE';
    }

    if (!offering.isBranchActive) {
      return 'BRANCH_INACTIVE';
    }

    if (!offering.isBranchMenuItemActive) {
      return 'BRANCH_MENU_ITEM_INACTIVE';
    }

    if (!offering.isMenuItemActive) {
      return 'MENU_ITEM_INACTIVE';
    }

    if (!offering.isAvailable) {
      return 'ITEM_UNAVAILABLE';
    }

    return null;
  }
}
