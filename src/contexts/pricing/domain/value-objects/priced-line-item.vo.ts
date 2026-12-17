import { InvalidPricingDataError } from '../errors/invalid-pricing-data.error.js';
import { PRICING_ERROR_CODE } from '../errors/pricing-error-code.js';
import { Money } from './money.vo.js';
import { PricingQuantity } from './pricing-quantity.vo.js';
import { ResolvedUnitPrice } from './resolved-unit-price.vo.js';

export interface PricedLineItemProps {
  readonly branchMenuItemId: string;
  readonly menuItemId: string | null;
  readonly quantity: PricingQuantity;
  readonly resolvedPrice: ResolvedUnitPrice | null;
  readonly lineTotal: Money | null;
  readonly lineDiscountTotal?: Money | null;
  readonly orderDiscountAllocated?: Money | null;
  readonly totalDiscount?: Money | null;
  readonly discountedLineTotal?: Money | null;
  readonly isOrderable: boolean;
  readonly includedInSubtotal: boolean;
  readonly unavailableReason: string | null;
}

interface NormalizedPricedLineItemProps {
  readonly branchMenuItemId: string;
  readonly menuItemId: string | null;
  readonly quantity: PricingQuantity;
  readonly resolvedPrice: ResolvedUnitPrice | null;
  readonly lineTotal: Money | null;
  readonly lineDiscountTotal: Money | null;
  readonly orderDiscountAllocated: Money | null;
  readonly totalDiscount: Money | null;
  readonly discountedLineTotal: Money | null;
  readonly isOrderable: boolean;
  readonly includedInSubtotal: boolean;
  readonly unavailableReason: string | null;
}

export class PricedLineItem {
  private constructor(private readonly props: NormalizedPricedLineItemProps) {}

  static create(props: PricedLineItemProps): PricedLineItem {
    const branchMenuItemId = props.branchMenuItemId?.trim();
    if (!branchMenuItemId) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.BRANCH_MENU_ITEM_ID_REQUIRED,
        'Branch menu item ID is required on priced line item.',
      );
    }

    const menuItemId =
      props.menuItemId === null ? null : props.menuItemId.trim() || null;

    if (!(props.quantity instanceof PricingQuantity)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.QUANTITY_INVALID,
        'Line item quantity must be a PricingQuantity.',
      );
    }

    if (
      props.resolvedPrice !== null &&
      !(props.resolvedPrice instanceof ResolvedUnitPrice)
    ) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.UNIT_PRICE_INVALID,
        'Resolved price must be a ResolvedUnitPrice or null.',
      );
    }

    if (props.lineTotal !== null && !(props.lineTotal instanceof Money)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.MONEY_INVALID,
        'Line total must be a Money instance or null.',
      );
    }

    let lineDiscountTotal: Money | null = null;
    let orderDiscountAllocated: Money | null = null;
    let totalDiscount: Money | null = null;
    let discountedLineTotal: Money | null = null;

    if (props.resolvedPrice === null) {
      if (
        props.lineTotal !== null ||
        (props.lineDiscountTotal !== undefined &&
          props.lineDiscountTotal !== null) ||
        (props.orderDiscountAllocated !== undefined &&
          props.orderDiscountAllocated !== null) ||
        (props.totalDiscount !== undefined && props.totalDiscount !== null) ||
        (props.discountedLineTotal !== undefined &&
          props.discountedLineTotal !== null) ||
        props.isOrderable ||
        props.includedInSubtotal
      ) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
          'Unresolved line item cannot have a line total, discounts, be orderable, or be included in subtotal.',
        );
      }
    } else {
      const expectedLineTotal = props.resolvedPrice.effectivePrice
        .toMoney()
        .multiplyByInteger(props.quantity.value);

      if (
        props.lineTotal === null ||
        !props.lineTotal.equals(expectedLineTotal)
      ) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
          'Line total must equal effective unit price multiplied by quantity.',
        );
      }

      const zero = Money.zero(props.lineTotal.currency);
      lineDiscountTotal = props.lineDiscountTotal ?? zero;
      orderDiscountAllocated = props.orderDiscountAllocated ?? zero;

      if (
        !(lineDiscountTotal instanceof Money) ||
        !(orderDiscountAllocated instanceof Money)
      ) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.MONEY_INVALID,
          'Line discount amounts must be Money instances.',
        );
      }

      const expectedTotalDiscount = lineDiscountTotal.add(orderDiscountAllocated);
      totalDiscount = props.totalDiscount ?? expectedTotalDiscount;
      if (
        !(totalDiscount instanceof Money) ||
        !totalDiscount.equals(expectedTotalDiscount)
      ) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
          'totalDiscount must equal lineDiscountTotal + orderDiscountAllocated.',
        );
      }

      const expectedDiscountedLineTotal =
        props.lineTotal.subtract(totalDiscount);
      discountedLineTotal =
        props.discountedLineTotal ?? expectedDiscountedLineTotal;
      if (
        !(discountedLineTotal instanceof Money) ||
        !discountedLineTotal.equals(expectedDiscountedLineTotal)
      ) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
          'discountedLineTotal must equal lineTotal - totalDiscount.',
        );
      }
    }

    if (
      props.includedInSubtotal &&
      (!props.isOrderable || props.lineTotal === null)
    ) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
        'Only orderable priced line items with a resolved line total can be included in subtotal.',
      );
    }

    const unavailableReason =
      props.unavailableReason === null
        ? null
        : props.unavailableReason.trim() || null;

    return new PricedLineItem({
      branchMenuItemId,
      menuItemId,
      quantity: props.quantity,
      resolvedPrice: props.resolvedPrice,
      lineTotal: props.lineTotal,
      lineDiscountTotal,
      orderDiscountAllocated,
      totalDiscount,
      discountedLineTotal,
      isOrderable: props.isOrderable,
      includedInSubtotal: props.includedInSubtotal,
      unavailableReason,
    });
  }

  get branchMenuItemId(): string {
    return this.props.branchMenuItemId;
  }

  get menuItemId(): string | null {
    return this.props.menuItemId;
  }

  get quantity(): PricingQuantity {
    return this.props.quantity;
  }

  get resolvedPrice(): ResolvedUnitPrice | null {
    return this.props.resolvedPrice;
  }

  get lineTotal(): Money | null {
    return this.props.lineTotal;
  }

  get lineDiscountTotal(): Money | null {
    return this.props.lineDiscountTotal;
  }

  get orderDiscountAllocated(): Money | null {
    return this.props.orderDiscountAllocated;
  }

  get totalDiscount(): Money | null {
    return this.props.totalDiscount;
  }

  get discountedLineTotal(): Money | null {
    return this.props.discountedLineTotal;
  }

  get isOrderable(): boolean {
    return this.props.isOrderable;
  }

  get includedInSubtotal(): boolean {
    return this.props.includedInSubtotal;
  }

  get unavailableReason(): string | null {
    return this.props.unavailableReason;
  }
}
