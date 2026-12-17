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

    if (!offering.isOrderable || offering.unavailableReason !== null) {
      if (offering.unavailableReason === 'ITEM_UNAVAILABLE') {
        throw new CartMenuItemNotAvailableError(branchMenuItemId);
      }

      throw new CartMenuItemNotOrderableError(
        branchMenuItemId,
        offering.unavailableReason ?? 'ITEM_UNAVAILABLE',
      );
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
        customerId: cart.owner.type === 'CUSTOMER' ? cart.owner.customerId : null,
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
      const pricedLine = pricingSnapshot.linesByBranchMenuItemId.get(
        item.branchMenuItemId,
      );

      // Authoritative orderability, unavailable reason, and monetary totals come from Pricing
      const unavailableReason: CartItemUnavailableReason | null = pricedLine
        ? pricedLine.unavailableReason
        : 'OFFERING_NOT_FOUND';
      const isOrderable = pricedLine ? pricedLine.isOrderable : false;

      totalQuantity += item.quantity;

      if (!isOrderable) {
        unavailableItemsCount += 1;
      }

      return {
        id: item.id,
        branchMenuItemId: item.branchMenuItemId,
        menuItemId: pricedLine?.menuItemId ?? offering?.menuItemId ?? null,
        nameFa: offering?.nameFa ?? null,
        nameEn: offering?.nameEn ?? null,
        imageId: offering?.imageId ?? null,
        quantity: item.quantity,
        unitPriceInToman: pricedLine?.unitPriceInToman ?? null,
        lineTotalInToman: pricedLine?.lineTotalInToman ?? null,
        discountTotalInToman: pricedLine?.discountTotalInToman ?? null,
        discountedLineTotalInToman:
          pricedLine?.discountedLineTotalInToman ?? null,
        isOrderable,
        unavailableReason,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      };
    });

    const hasBranchInactivePricingLine = items.some(
      (line) =>
        line.unavailableReason === 'ORGANIZATION_INACTIVE' ||
        line.unavailableReason === 'BRANCH_INACTIVE',
    );

    const branch: CartBranchSummaryReadModel | null = branchSummary
      ? {
          id: branchSummary.branchId,
          organizationId: branchSummary.organizationId,
          nameFa: branchSummary.nameFa,
          nameEn: branchSummary.nameEn,
          isActive:
            branchSummary.isOrganizationActive &&
            branchSummary.isBranchActive &&
            !hasBranchInactivePricingLine,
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
}
