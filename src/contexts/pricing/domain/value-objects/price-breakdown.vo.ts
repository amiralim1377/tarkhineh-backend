import { InvalidPricingDataError } from '../errors/invalid-pricing-data.error.js';
import { PRICING_ERROR_CODE } from '../errors/pricing-error-code.js';
import {
  PRICING_CURRENCY,
  type PricingCurrency,
} from '../types/pricing-currency.type.js';
import { TAX_CALCULATION_BASIS } from '../types/tax-calculation-basis.type.js';
import { AppliedCharge } from './applied-charge.vo.js';
import { AppliedPromotionSnapshot } from './applied-promotion-snapshot.vo.js';
import { Money } from './money.vo.js';
import { TaxSummary } from './tax-summary.vo.js';

export interface PriceBreakdownProps {
  readonly currency: PricingCurrency;
  readonly itemsSubtotal: Money;
  readonly lineDiscountsTotal?: Money;
  readonly orderDiscountsTotal?: Money;
  readonly discountsTotal?: Money;
  readonly discountedItemsSubtotal?: Money;
  readonly appliedPromotions?: readonly AppliedPromotionSnapshot[];
  readonly charges: readonly AppliedCharge[];
  readonly chargesTotal: Money;
  readonly taxSummary: TaxSummary;
  readonly finalTotal: Money;
  readonly orderableItemsCount: number;
  readonly unavailableItemsCount: number;
  readonly totalQuantity: number;
}

interface NormalizedPriceBreakdownProps {
  readonly currency: PricingCurrency;
  readonly itemsSubtotal: Money;
  readonly lineDiscountsTotal: Money;
  readonly orderDiscountsTotal: Money;
  readonly discountsTotal: Money;
  readonly discountedItemsSubtotal: Money;
  readonly appliedPromotions: readonly AppliedPromotionSnapshot[];
  readonly charges: readonly AppliedCharge[];
  readonly chargesTotal: Money;
  readonly taxSummary: TaxSummary;
  readonly finalTotal: Money;
  readonly orderableItemsCount: number;
  readonly unavailableItemsCount: number;
  readonly totalQuantity: number;
}

export class PriceBreakdown {
  private constructor(private readonly props: NormalizedPriceBreakdownProps) {}

  static create(props: PriceBreakdownProps): PriceBreakdown {
    if (!Object.values(PRICING_CURRENCY).includes(props.currency)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.CURRENCY_INVALID,
        `Unsupported currency "${String(props.currency)}".`,
      );
    }

    if (
      !(props.itemsSubtotal instanceof Money) ||
      !(props.chargesTotal instanceof Money) ||
      !(props.finalTotal instanceof Money)
    ) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.MONEY_INVALID,
        'Breakdown monetary totals must be Money instances.',
      );
    }

    if (!(props.taxSummary instanceof TaxSummary)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
        'Price breakdown requires a valid TaxSummary.',
      );
    }

    const chargeCodes = new Set<string>();
    const chargeAmounts: Money[] = [];
    const taxableChargeAmounts: Money[] = [];

    for (const charge of props.charges) {
      if (!(charge instanceof AppliedCharge)) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
          'Breakdown charges must be AppliedCharge instances.',
        );
      }

      if (chargeCodes.has(charge.code)) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.DUPLICATE_CHARGE_CODE,
          `Duplicate applied charge code "${charge.code}" in price breakdown.`,
        );
      }

      chargeCodes.add(charge.code);
      chargeAmounts.push(charge.amount);
      if (charge.taxable) {
        taxableChargeAmounts.push(charge.amount);
      }
    }

    const expectedChargesTotal = Money.sum(chargeAmounts, props.currency);
    if (!props.chargesTotal.equals(expectedChargesTotal)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
        'Breakdown charges total does not equal the sum of applied charges.',
      );
    }

    const zero = Money.zero(props.currency);
    const appliedPromotions = props.appliedPromotions ?? [];
    const seenPromotionIds = new Set<string>();
    const linePromotionDiscounts: Money[] = [];
    const orderPromotionDiscounts: Money[] = [];

    for (const promo of appliedPromotions) {
      if (!(promo instanceof AppliedPromotionSnapshot)) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
          'Breakdown appliedPromotions must contain AppliedPromotionSnapshot instances.',
        );
      }

      if (seenPromotionIds.has(promo.promotionId)) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.DUPLICATE_PROMOTION_ID,
          `Duplicate promotionId "${promo.promotionId}" in price breakdown.`,
        );
      }
      seenPromotionIds.add(promo.promotionId);

      if (promo.targetType === 'ORDER') {
        orderPromotionDiscounts.push(promo.discountAmount);
      } else {
        linePromotionDiscounts.push(promo.discountAmount);
      }
    }

    const expectedLinePromoSum = Money.sum(
      linePromotionDiscounts,
      props.currency,
    );
    const expectedOrderPromoSum = Money.sum(
      orderPromotionDiscounts,
      props.currency,
    );

    const lineDiscountsTotal = props.lineDiscountsTotal ?? expectedLinePromoSum;
    const orderDiscountsTotal =
      props.orderDiscountsTotal ?? expectedOrderPromoSum;

    if (
      !(lineDiscountsTotal instanceof Money) ||
      !(orderDiscountsTotal instanceof Money)
    ) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.MONEY_INVALID,
        'Breakdown discount totals must be Money instances.',
      );
    }

    if (
      !lineDiscountsTotal.equals(expectedLinePromoSum) ||
      !orderDiscountsTotal.equals(expectedOrderPromoSum)
    ) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
        'Breakdown discount totals do not equal the sum of applied promotion snapshots.',
      );
    }

    const expectedDiscountsTotal = lineDiscountsTotal.add(orderDiscountsTotal);
    const discountsTotal = props.discountsTotal ?? expectedDiscountsTotal;
    if (
      !(discountsTotal instanceof Money) ||
      !discountsTotal.equals(expectedDiscountsTotal)
    ) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
        'Breakdown discountsTotal does not equal lineDiscountsTotal + orderDiscountsTotal.',
      );
    }

    const expectedDiscountedSubtotal =
      props.itemsSubtotal.subtract(discountsTotal);
    const discountedItemsSubtotal =
      props.discountedItemsSubtotal ?? expectedDiscountedSubtotal;
    if (
      !(discountedItemsSubtotal instanceof Money) ||
      !discountedItemsSubtotal.equals(expectedDiscountedSubtotal)
    ) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
        'Breakdown discountedItemsSubtotal does not equal itemsSubtotal - discountsTotal.',
      );
    }

    const expectedTaxableAmount =
      props.taxSummary.basis === TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL
        ? discountedItemsSubtotal
        : discountedItemsSubtotal.add(
            Money.sum(taxableChargeAmounts, props.currency),
          );

    if (!props.taxSummary.taxableAmount.equals(expectedTaxableAmount)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
        'Taxable amount does not match the configured tax calculation basis.',
      );
    }

    const expectedFinalTotal = discountedItemsSubtotal
      .add(props.chargesTotal)
      .add(props.taxSummary.taxAmount);

    if (!props.finalTotal.equals(expectedFinalTotal)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
        'Final total must equal discounted items subtotal plus charges total plus tax amount.',
      );
    }

    if (
      !Number.isSafeInteger(props.orderableItemsCount) ||
      props.orderableItemsCount < 0 ||
      !Number.isSafeInteger(props.unavailableItemsCount) ||
      props.unavailableItemsCount < 0 ||
      !Number.isSafeInteger(props.totalQuantity) ||
      props.totalQuantity < 0
    ) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
        'Breakdown item counts and total quantity must be non-negative safe integers.',
      );
    }

    return new PriceBreakdown({
      currency: props.currency,
      itemsSubtotal: props.itemsSubtotal,
      lineDiscountsTotal: lineDiscountsTotal ?? zero,
      orderDiscountsTotal: orderDiscountsTotal ?? zero,
      discountsTotal,
      discountedItemsSubtotal,
      appliedPromotions: Object.freeze([...appliedPromotions]),
      charges: Object.freeze([...props.charges]),
      chargesTotal: props.chargesTotal,
      taxSummary: props.taxSummary,
      finalTotal: props.finalTotal,
      orderableItemsCount: props.orderableItemsCount,
      unavailableItemsCount: props.unavailableItemsCount,
      totalQuantity: props.totalQuantity,
    });
  }

  get currency(): PricingCurrency {
    return this.props.currency;
  }

  get itemsSubtotal(): Money {
    return this.props.itemsSubtotal;
  }

  get lineDiscountsTotal(): Money {
    return this.props.lineDiscountsTotal;
  }

  get orderDiscountsTotal(): Money {
    return this.props.orderDiscountsTotal;
  }

  get discountsTotal(): Money {
    return this.props.discountsTotal;
  }

  get discountedItemsSubtotal(): Money {
    return this.props.discountedItemsSubtotal;
  }

  get appliedPromotions(): readonly AppliedPromotionSnapshot[] {
    return this.props.appliedPromotions;
  }

  get charges(): readonly AppliedCharge[] {
    return this.props.charges;
  }

  get chargesTotal(): Money {
    return this.props.chargesTotal;
  }

  get taxSummary(): TaxSummary {
    return this.props.taxSummary;
  }

  get finalTotal(): Money {
    return this.props.finalTotal;
  }

  get orderableItemsCount(): number {
    return this.props.orderableItemsCount;
  }

  get unavailableItemsCount(): number {
    return this.props.unavailableItemsCount;
  }

  get totalQuantity(): number {
    return this.props.totalQuantity;
  }
}
