import { InvalidOrderDataError } from '../errors/invalid-order-data.error.js';
import { ORDER_ERROR_CODE } from '../errors/order-error-code.js';
import {
  ORDER_PRICE_SOURCE,
  type OrderPriceSource,
} from '../types/order-pricing-snapshot.type.js';
import { OrderMoney } from './order-money.vo.js';
import { OrderQuantity } from './order-quantity.vo.js';

export interface OrderItemPricingProps {
  readonly basePriceInToman: number;
  readonly branchOverridePriceInToman: number | null;
  readonly effectiveUnitPriceInToman: number;
  readonly priceSource: OrderPriceSource;
  readonly quantity: OrderQuantity;
  readonly lineTotalInToman: number;
  readonly lineDiscountTotalInToman: number;
  readonly orderDiscountAllocatedInToman: number;
  readonly totalDiscountInToman: number;
  readonly discountedLineTotalInToman: number;
}

export class OrderItemPricing {
  private constructor(
    private readonly props: {
      readonly basePrice: OrderMoney;
      readonly branchOverridePrice: OrderMoney | null;
      readonly effectiveUnitPrice: OrderMoney;
      readonly priceSource: OrderPriceSource;
      readonly lineTotal: OrderMoney;
      readonly lineDiscountTotal: OrderMoney;
      readonly orderDiscountAllocated: OrderMoney;
      readonly totalDiscount: OrderMoney;
      readonly discountedLineTotal: OrderMoney;
    },
  ) {}

  static create(props: OrderItemPricingProps): OrderItemPricing {
    if (!(props.quantity instanceof OrderQuantity)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.QUANTITY_INVALID,
        'quantity must be an OrderQuantity instance.',
      );
    }

    if (!Object.values(ORDER_PRICE_SOURCE).includes(props.priceSource)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
        `Unsupported price source "${String(props.priceSource)}".`,
      );
    }

    const basePrice = OrderMoney.fromToman(props.basePriceInToman);
    if (basePrice.amountInToman <= 0) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
        'Base unit price must be greater than zero.',
      );
    }

    const branchOverridePrice =
      props.branchOverridePriceInToman === null
        ? null
        : OrderMoney.fromToman(props.branchOverridePriceInToman);
    if (branchOverridePrice !== null && branchOverridePrice.amountInToman <= 0) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
        'Branch override unit price must be greater than zero.',
      );
    }

    const effectiveUnitPrice = OrderMoney.fromToman(
      props.effectiveUnitPriceInToman,
    );
    const expectedSource =
      branchOverridePrice !== null
        ? ORDER_PRICE_SOURCE.BRANCH_OVERRIDE
        : ORDER_PRICE_SOURCE.BASE_PRICE;
    if (props.priceSource !== expectedSource) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.FINANCIAL_RECONCILIATION_FAILED,
        `Order item priceSource must be "${expectedSource}".`,
      );
    }

    const expectedEffective = branchOverridePrice ?? basePrice;
    if (!effectiveUnitPrice.equals(expectedEffective)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.FINANCIAL_RECONCILIATION_FAILED,
        'Order item effectiveUnitPrice does not match base/override price.',
      );
    }

    const lineTotal = OrderMoney.fromToman(props.lineTotalInToman);
    const expectedLineTotalBigInt =
      effectiveUnitPrice.toBigInt() * BigInt(props.quantity.value);
    if (lineTotal.toBigInt() !== expectedLineTotalBigInt) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.FINANCIAL_RECONCILIATION_FAILED,
        'Order item lineTotal does not equal effectiveUnitPrice * quantity.',
      );
    }

    const lineDiscountTotal = OrderMoney.fromToman(
      props.lineDiscountTotalInToman,
    );
    const orderDiscountAllocated = OrderMoney.fromToman(
      props.orderDiscountAllocatedInToman,
    );
    const totalDiscount = OrderMoney.fromToman(props.totalDiscountInToman);
    const discountedLineTotal = OrderMoney.fromToman(
      props.discountedLineTotalInToman,
    );

    if (
      totalDiscount.toBigInt() !==
      lineDiscountTotal.toBigInt() + orderDiscountAllocated.toBigInt()
    ) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.FINANCIAL_RECONCILIATION_FAILED,
        'Order item totalDiscount must equal lineDiscountTotal + orderDiscountAllocated.',
      );
    }

    if (totalDiscount.toBigInt() > lineTotal.toBigInt()) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.FINANCIAL_RECONCILIATION_FAILED,
        'Order item totalDiscount cannot exceed lineTotal.',
      );
    }

    if (
      discountedLineTotal.toBigInt() !==
      lineTotal.toBigInt() - totalDiscount.toBigInt()
    ) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.FINANCIAL_RECONCILIATION_FAILED,
        'Order item discountedLineTotal must equal lineTotal - totalDiscount.',
      );
    }

    return new OrderItemPricing({
      basePrice,
      branchOverridePrice,
      effectiveUnitPrice,
      priceSource: props.priceSource,
      lineTotal,
      lineDiscountTotal,
      orderDiscountAllocated,
      totalDiscount,
      discountedLineTotal,
    });
  }

  get basePrice(): OrderMoney {
    return this.props.basePrice;
  }

  get branchOverridePrice(): OrderMoney | null {
    return this.props.branchOverridePrice;
  }

  get effectiveUnitPrice(): OrderMoney {
    return this.props.effectiveUnitPrice;
  }

  get priceSource(): OrderPriceSource {
    return this.props.priceSource;
  }

  get lineTotal(): OrderMoney {
    return this.props.lineTotal;
  }

  get lineDiscountTotal(): OrderMoney {
    return this.props.lineDiscountTotal;
  }

  get orderDiscountAllocated(): OrderMoney {
    return this.props.orderDiscountAllocated;
  }

  get totalDiscount(): OrderMoney {
    return this.props.totalDiscount;
  }

  get discountedLineTotal(): OrderMoney {
    return this.props.discountedLineTotal;
  }
}
