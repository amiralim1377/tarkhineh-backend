import { InvalidOrderDataError } from '../errors/invalid-order-data.error.js';
import { ORDER_ERROR_CODE } from '../errors/order-error-code.js';
import {
  ORDER_CURRENCY,
  ORDER_ROUNDING_MODE,
  ORDER_TAX_CALCULATION_BASIS,
  type OrderCurrency,
  type OrderRoundingMode,
  type OrderTaxCalculationBasis,
} from '../types/order-pricing-snapshot.type.js';
import { OrderAppliedCharge } from './order-applied-charge.vo.js';
import { OrderAppliedPromotionSnapshot } from './order-applied-promotion.vo.js';
import { OrderMoney } from './order-money.vo.js';
import { normalizeRequiredOrderText } from './order-validation.helper.js';

export interface OrderPricingBreakdownProps {
  readonly pricingQuoteId: string;
  readonly isPolicyConfigured: boolean;
  readonly currency?: OrderCurrency;
  readonly itemsSubtotalInToman: number;
  readonly lineDiscountsTotalInToman: number;
  readonly orderDiscountsTotalInToman: number;
  readonly discountsTotalInToman: number;
  readonly discountedItemsSubtotalInToman: number;
  readonly chargesTotalInToman: number;
  readonly taxRateBps: number;
  readonly taxCalculationBasis: OrderTaxCalculationBasis;
  readonly roundingMode: OrderRoundingMode;
  readonly taxableAmountInToman: number;
  readonly taxAmountInToman: number;
  readonly finalTotalInToman: number;
  readonly appliedCharges: readonly OrderAppliedCharge[];
  readonly appliedPromotions: readonly OrderAppliedPromotionSnapshot[];
}

export class OrderPricingBreakdown {
  private constructor(
    private readonly props: {
      readonly pricingQuoteId: string;
      readonly isPolicyConfigured: boolean;
      readonly currency: OrderCurrency;
      readonly itemsSubtotal: OrderMoney;
      readonly lineDiscountsTotal: OrderMoney;
      readonly orderDiscountsTotal: OrderMoney;
      readonly discountsTotal: OrderMoney;
      readonly discountedItemsSubtotal: OrderMoney;
      readonly chargesTotal: OrderMoney;
      readonly taxRateBps: number;
      readonly taxCalculationBasis: OrderTaxCalculationBasis;
      readonly roundingMode: OrderRoundingMode;
      readonly taxableAmount: OrderMoney;
      readonly taxAmount: OrderMoney;
      readonly finalTotal: OrderMoney;
      readonly appliedCharges: readonly OrderAppliedCharge[];
      readonly appliedPromotions: readonly OrderAppliedPromotionSnapshot[];
    },
  ) {}

  static create(props: OrderPricingBreakdownProps): OrderPricingBreakdown {
    const pricingQuoteId = normalizeRequiredOrderText(
      props.pricingQuoteId,
      ORDER_ERROR_CODE.PRICING_QUOTE_ID_REQUIRED,
      'Pricing quote ID',
    );
    const currency = props.currency ?? ORDER_CURRENCY.TOMAN;
    if (currency !== ORDER_CURRENCY.TOMAN) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
        `Unsupported currency "${String(currency)}".`,
      );
    }

    if (
      !Number.isSafeInteger(props.taxRateBps) ||
      props.taxRateBps < 0 ||
      props.taxRateBps > 10_000
    ) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
        'taxRateBps must be between 0 and 10000.',
      );
    }

    if (
      !Object.values(ORDER_TAX_CALCULATION_BASIS).includes(
        props.taxCalculationBasis,
      )
    ) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
        `Invalid taxCalculationBasis "${String(props.taxCalculationBasis)}".`,
      );
    }

    if (!Object.values(ORDER_ROUNDING_MODE).includes(props.roundingMode)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
        `Invalid roundingMode "${String(props.roundingMode)}".`,
      );
    }

    const itemsSubtotal = OrderMoney.fromToman(props.itemsSubtotalInToman, currency);
    const lineDiscountsTotal = OrderMoney.fromToman(
      props.lineDiscountsTotalInToman,
      currency,
    );
    const orderDiscountsTotal = OrderMoney.fromToman(
      props.orderDiscountsTotalInToman,
      currency,
    );
    const discountsTotal = OrderMoney.fromToman(
      props.discountsTotalInToman,
      currency,
    );
    const discountedItemsSubtotal = OrderMoney.fromToman(
      props.discountedItemsSubtotalInToman,
      currency,
    );
    const chargesTotal = OrderMoney.fromToman(props.chargesTotalInToman, currency);
    const taxableAmount = OrderMoney.fromToman(
      props.taxableAmountInToman,
      currency,
    );
    const taxAmount = OrderMoney.fromToman(props.taxAmountInToman, currency);
    const finalTotal = OrderMoney.fromToman(props.finalTotalInToman, currency);

    const seenChargeCodes = new Set<string>();
    for (const charge of props.appliedCharges) {
      if (!(charge instanceof OrderAppliedCharge)) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
          'appliedCharges must contain OrderAppliedCharge instances.',
        );
      }
      if (seenChargeCodes.has(charge.code)) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
          `Duplicate applied charge code "${charge.code}" on order snapshot.`,
        );
      }
      seenChargeCodes.add(charge.code);
    }

    const seenPromotionIds = new Set<string>();
    for (const promotion of props.appliedPromotions) {
      if (!(promotion instanceof OrderAppliedPromotionSnapshot)) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
          'appliedPromotions must contain OrderAppliedPromotionSnapshot instances.',
        );
      }
      if (seenPromotionIds.has(promotion.promotionId)) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
          `Duplicate applied promotionId "${promotion.promotionId}" on order snapshot.`,
        );
      }
      seenPromotionIds.add(promotion.promotionId);
    }

    if (
      discountsTotal.toBigInt() !==
      lineDiscountsTotal.toBigInt() + orderDiscountsTotal.toBigInt()
    ) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.FINANCIAL_RECONCILIATION_FAILED,
        'Order discountsTotal must equal lineDiscountsTotal + orderDiscountsTotal.',
      );
    }

    if (discountsTotal.toBigInt() > itemsSubtotal.toBigInt()) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.FINANCIAL_RECONCILIATION_FAILED,
        'Order discountsTotal cannot exceed itemsSubtotal.',
      );
    }

    if (
      discountedItemsSubtotal.toBigInt() !==
      itemsSubtotal.toBigInt() - discountsTotal.toBigInt()
    ) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.FINANCIAL_RECONCILIATION_FAILED,
        'Order discountedItemsSubtotal must equal itemsSubtotal - discountsTotal.',
      );
    }

    const summedCharges = OrderMoney.sumBigInt(
      props.appliedCharges.map((charge) => charge.amount),
      'appliedChargesTotal',
      currency,
    );
    if (chargesTotal.toBigInt() !== summedCharges) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.FINANCIAL_RECONCILIATION_FAILED,
        'Order chargesTotal does not equal the sum of appliedCharges.',
      );
    }

    const summedPromotions = OrderMoney.sumBigInt(
      props.appliedPromotions.map((promotion) => promotion.discountAmount),
      'appliedPromotionsDiscountTotal',
      currency,
    );
    if (discountsTotal.toBigInt() !== summedPromotions) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.FINANCIAL_RECONCILIATION_FAILED,
        'Order discountsTotal does not equal the sum of appliedPromotions.',
      );
    }

    const taxableChargesSum = OrderMoney.sumBigInt(
      props.appliedCharges
        .filter((charge) => charge.taxable)
        .map((charge) => charge.amount),
      'taxableChargesTotal',
      currency,
    );
    const expectedTaxableAmount =
      props.taxCalculationBasis ===
      ORDER_TAX_CALCULATION_BASIS.SUBTOTAL_AND_TAXABLE_CHARGES
        ? discountedItemsSubtotal.toBigInt() + taxableChargesSum
        : discountedItemsSubtotal.toBigInt();

    if (taxableAmount.toBigInt() !== expectedTaxableAmount) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.FINANCIAL_RECONCILIATION_FAILED,
        'Order taxableAmount does not reconcile with discountedItemsSubtotal and taxable charges.',
      );
    }

    if (props.taxRateBps === 0 && taxAmount.toBigInt() !== 0n) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.FINANCIAL_RECONCILIATION_FAILED,
        'Order taxAmount must be 0 when taxRateBps is 0.',
      );
    }

    if (
      props.taxRateBps === 10_000 &&
      taxAmount.toBigInt() !== taxableAmount.toBigInt()
    ) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.FINANCIAL_RECONCILIATION_FAILED,
        'Order taxAmount must equal taxableAmount when taxRateBps is 10000.',
      );
    }

    const expectedFinalTotal =
      discountedItemsSubtotal.toBigInt() +
      chargesTotal.toBigInt() +
      taxAmount.toBigInt();
    if (finalTotal.toBigInt() !== expectedFinalTotal) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.FINANCIAL_RECONCILIATION_FAILED,
        'Order finalTotal must equal discountedItemsSubtotal + chargesTotal + taxAmount.',
      );
    }

    return new OrderPricingBreakdown({
      pricingQuoteId,
      isPolicyConfigured: Boolean(props.isPolicyConfigured),
      currency,
      itemsSubtotal,
      lineDiscountsTotal,
      orderDiscountsTotal,
      discountsTotal,
      discountedItemsSubtotal,
      chargesTotal,
      taxRateBps: props.taxRateBps,
      taxCalculationBasis: props.taxCalculationBasis,
      roundingMode: props.roundingMode,
      taxableAmount,
      taxAmount,
      finalTotal,
      appliedCharges: Object.freeze([...props.appliedCharges]),
      appliedPromotions: Object.freeze([...props.appliedPromotions]),
    });
  }

  get pricingQuoteId(): string {
    return this.props.pricingQuoteId;
  }

  get isPolicyConfigured(): boolean {
    return this.props.isPolicyConfigured;
  }

  get currency(): OrderCurrency {
    return this.props.currency;
  }

  get itemsSubtotal(): OrderMoney {
    return this.props.itemsSubtotal;
  }

  get lineDiscountsTotal(): OrderMoney {
    return this.props.lineDiscountsTotal;
  }

  get orderDiscountsTotal(): OrderMoney {
    return this.props.orderDiscountsTotal;
  }

  get discountsTotal(): OrderMoney {
    return this.props.discountsTotal;
  }

  get discountedItemsSubtotal(): OrderMoney {
    return this.props.discountedItemsSubtotal;
  }

  get chargesTotal(): OrderMoney {
    return this.props.chargesTotal;
  }

  get taxRateBps(): number {
    return this.props.taxRateBps;
  }

  get taxCalculationBasis(): OrderTaxCalculationBasis {
    return this.props.taxCalculationBasis;
  }

  get roundingMode(): OrderRoundingMode {
    return this.props.roundingMode;
  }

  get taxableAmount(): OrderMoney {
    return this.props.taxableAmount;
  }

  get taxAmount(): OrderMoney {
    return this.props.taxAmount;
  }

  get finalTotal(): OrderMoney {
    return this.props.finalTotal;
  }

  get appliedCharges(): readonly OrderAppliedCharge[] {
    return this.props.appliedCharges;
  }

  get appliedPromotions(): readonly OrderAppliedPromotionSnapshot[] {
    return this.props.appliedPromotions;
  }
}
