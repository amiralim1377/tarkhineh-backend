import { describe, expect, it } from 'vitest';

import { InvalidOrderDataError } from '../errors/invalid-order-data.error.js';
import { OrderCalculationOverflowError } from '../errors/order-calculation-overflow.error.js';
import { ORDER_ERROR_CODE } from '../errors/order-error-code.js';
import { ORDER_FULFILLMENT_TYPE } from '../types/order-fulfillment-type.type.js';
import {
  ORDER_CHARGE_TYPE,
  ORDER_PRICE_SOURCE,
  ORDER_ROUNDING_MODE,
  ORDER_TAX_CALCULATION_BASIS,
} from '../types/order-pricing-snapshot.type.js';
import {
  ORDER_DISCOUNT_APPLICATION_BASIS,
  ORDER_DISCOUNT_EFFECT_TYPE,
  ORDER_DISCOUNT_TARGET_TYPE,
  ORDER_PROMOTION_ACTIVATION_SOURCE,
  ORDER_PROMOTION_STACKING_MODE,
} from '../types/order-promotion-snapshot.type.js';
import { OrderAppliedCharge } from './order-applied-charge.vo.js';
import {
  OrderAppliedPromotionSnapshot,
  OrderPromotionLineAllocation,
} from './order-applied-promotion.vo.js';
import { OrderCustomerContact } from './order-customer-contact.vo.js';
import { OrderDeliveryAddress } from './order-delivery-address.vo.js';
import { OrderFulfillmentDetails } from './order-fulfillment-details.vo.js';
import { OrderItemPricing } from './order-item-pricing.vo.js';
import { OrderMoney } from './order-money.vo.js';
import { OrderNumber } from './order-number.vo.js';
import { OrderPricingBreakdown } from './order-pricing-breakdown.vo.js';
import { OrderQuantity } from './order-quantity.vo.js';

describe('Order Value Objects (Unit)', () => {
  describe('OrderNumber', () => {
    it('generates and parses valid uppercase order numbers', () => {
      const date = new Date('2026-12-20T10:15:00.000Z');
      const generated = OrderNumber.generate(date);

      expect(generated.value).toMatch(
        /^ORD-20261220-[2-9A-HJ-NP-Z]{8}$/,
      );
      expect(OrderNumber.fromString(` ${generated.value.toLowerCase()} `).equals(generated)).toBe(true);
    });

    it('rejects malformed or impossible date segments', () => {
      expect(() => OrderNumber.fromString('INVALID')).toThrow(
        InvalidOrderDataError,
      );
      expect(() => OrderNumber.fromString('ORD-20261301-23456789')).toThrow(
        InvalidOrderDataError,
      );
    });
  });

  describe('OrderMoney & OrderQuantity', () => {
    it('rejects negative values and BigInt overflow', () => {
      expect(() => OrderMoney.fromToman(-1)).toThrow(InvalidOrderDataError);
      expect(() =>
        OrderMoney.fromBigIntToman(
          BigInt(Number.MAX_SAFE_INTEGER) + 1n,
          'finalTotal',
        ),
      ).toThrow(OrderCalculationOverflowError);

      expect(() => OrderQuantity.create(0)).toThrow(InvalidOrderDataError);
      expect(() => OrderQuantity.create(1.5)).toThrow(InvalidOrderDataError);
    });
  });

  describe('OrderFulfillmentDetails', () => {
    const validAddress = OrderDeliveryAddress.create({
      addressLine: 'No 12, Valiasr St',
      city: 'Tehran',
    });
    const fullContact = OrderCustomerContact.create({
      name: 'Sara',
      phoneNumber: '+989121112233',
    });

    it('enforces address, recipient name, E.164 phone, and null table on DELIVERY', () => {
      const delivery = OrderFulfillmentDetails.create({
        type: ORDER_FULFILLMENT_TYPE.DELIVERY,
        deliveryAddress: validAddress,
        contact: fullContact,
      });
      expect(delivery.type).toBe(ORDER_FULFILLMENT_TYPE.DELIVERY);
      expect(delivery.deliveryAddress?.city).toBe('Tehran');

      expect(() =>
        OrderFulfillmentDetails.create({
          type: ORDER_FULFILLMENT_TYPE.DELIVERY,
          deliveryAddress: null,
          contact: fullContact,
        }),
      ).toThrow(InvalidOrderDataError);

      expect(() =>
        OrderFulfillmentDetails.create({
          type: ORDER_FULFILLMENT_TYPE.DELIVERY,
          deliveryAddress: validAddress,
          tableNumber: 'T1',
          contact: fullContact,
        }),
      ).toThrow(InvalidOrderDataError);

      expect(() =>
        OrderFulfillmentDetails.create({
          type: ORDER_FULFILLMENT_TYPE.DELIVERY,
          deliveryAddress: validAddress,
          contact: OrderCustomerContact.create({
            name: 'Sara',
            phoneNumber: null,
          }),
        }),
      ).toThrow(InvalidOrderDataError);

      expect(() =>
        OrderCustomerContact.create({ name: 'Sara', phoneNumber: '09121112233' }),
      ).toThrow(InvalidOrderDataError);
    });

    it('forbids deliveryAddress on PICKUP and DINE_IN and forbids tableNumber on PICKUP', () => {
      expect(() =>
        OrderFulfillmentDetails.create({
          type: ORDER_FULFILLMENT_TYPE.PICKUP,
          deliveryAddress: validAddress,
          contact: OrderCustomerContact.create({}),
        }),
      ).toThrow(InvalidOrderDataError);

      expect(() =>
        OrderFulfillmentDetails.create({
          type: ORDER_FULFILLMENT_TYPE.PICKUP,
          tableNumber: 'T-5',
          contact: OrderCustomerContact.create({}),
        }),
      ).toThrow(InvalidOrderDataError);

      const dineIn = OrderFulfillmentDetails.create({
        type: ORDER_FULFILLMENT_TYPE.DINE_IN,
        tableNumber: ' T-5 ',
        contact: OrderCustomerContact.create({}),
      });
      expect(dineIn.tableNumber).toBe('T-5');
    });
  });

  describe('OrderItemPricing & OrderPricingBreakdown', () => {
    it('enforces item price source, line multiplication, and discount consistency', () => {
      const qty = OrderQuantity.create(2);
      const valid = OrderItemPricing.create({
        basePriceInToman: 100_000,
        branchOverridePriceInToman: 90_000,
        effectiveUnitPriceInToman: 90_000,
        priceSource: ORDER_PRICE_SOURCE.BRANCH_OVERRIDE,
        quantity: qty,
        lineTotalInToman: 180_000,
        lineDiscountTotalInToman: 18_000,
        orderDiscountAllocatedInToman: 2_000,
        totalDiscountInToman: 20_000,
        discountedLineTotalInToman: 160_000,
      });
      expect(valid.discountedLineTotal.amountInToman).toBe(160_000);

      let caught: unknown;
      try {
        OrderItemPricing.create({
          basePriceInToman: 100_000,
          branchOverridePriceInToman: null,
          effectiveUnitPriceInToman: 100_000,
          priceSource: ORDER_PRICE_SOURCE.BRANCH_OVERRIDE,
          quantity: qty,
          lineTotalInToman: 200_000,
          lineDiscountTotalInToman: 0,
          orderDiscountAllocatedInToman: 0,
          totalDiscountInToman: 0,
          discountedLineTotalInToman: 200_000,
        });
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(InvalidOrderDataError);
      expect((caught as InvalidOrderDataError).code).toBe(
        ORDER_ERROR_CODE.FINANCIAL_RECONCILIATION_FAILED,
      );
    });

    it('reconciles charges, promotions, tax basis, and final total', () => {
      const promo = OrderAppliedPromotionSnapshot.create({
        promotionId: 'promo-1',
        promotionName: 'Welcome 10%',
        promotionVersion: 1,
        activationSource: ORDER_PROMOTION_ACTIVATION_SOURCE.COUPON,
        couponId: 'coupon-1',
        couponCode: 'WELCOME10',
        targetType: ORDER_DISCOUNT_TARGET_TYPE.ORDER,
        effectType: ORDER_DISCOUNT_EFFECT_TYPE.PERCENTAGE,
        percentageBps: 1000,
        applicationBasis: ORDER_DISCOUNT_APPLICATION_BASIS.ONCE_PER_ORDER,
        priority: 10,
        stackingMode: ORDER_PROMOTION_STACKING_MODE.COMBINABLE,
        discountAmount: OrderMoney.fromToman(20_000),
        lineAllocations: [
          OrderPromotionLineAllocation.create({
            branchMenuItemId: 'bmi-1',
            allocatedDiscount: OrderMoney.fromToman(20_000),
          }),
        ],
      });

      const charge = OrderAppliedCharge.create({
        code: 'PACKAGING',
        type: ORDER_CHARGE_TYPE.PACKAGING,
        label: 'Packaging Fee',
        amount: OrderMoney.fromToman(10_000),
        taxable: true,
      });

      const breakdown = OrderPricingBreakdown.create({
        pricingQuoteId: 'quote-1',
        isPolicyConfigured: true,
        itemsSubtotalInToman: 200_000,
        lineDiscountsTotalInToman: 0,
        orderDiscountsTotalInToman: 20_000,
        discountsTotalInToman: 20_000,
        discountedItemsSubtotalInToman: 180_000,
        chargesTotalInToman: 10_000,
        taxRateBps: 900,
        taxCalculationBasis:
          ORDER_TAX_CALCULATION_BASIS.SUBTOTAL_AND_TAXABLE_CHARGES,
        roundingMode: ORDER_ROUNDING_MODE.HALF_UP,
        taxableAmountInToman: 190_000,
        taxAmountInToman: 17_100,
        finalTotalInToman: 207_100,
        appliedCharges: [charge],
        appliedPromotions: [promo],
      });

      expect(breakdown.finalTotal.amountInToman).toBe(207_100);

      expect(() =>
        OrderPricingBreakdown.create({
          pricingQuoteId: 'quote-1',
          isPolicyConfigured: true,
          itemsSubtotalInToman: 200_000,
          lineDiscountsTotalInToman: 0,
          orderDiscountsTotalInToman: 20_000,
          discountsTotalInToman: 20_000,
          discountedItemsSubtotalInToman: 180_000,
          chargesTotalInToman: 10_000,
          taxRateBps: 900,
          taxCalculationBasis:
            ORDER_TAX_CALCULATION_BASIS.SUBTOTAL_AND_TAXABLE_CHARGES,
          roundingMode: ORDER_ROUNDING_MODE.HALF_UP,
          taxableAmountInToman: 190_000,
          taxAmountInToman: 17_100,
          finalTotalInToman: 207_000, // corrupted
          appliedCharges: [charge],
          appliedPromotions: [promo],
        }),
      ).toThrow(InvalidOrderDataError);
    });
  });
});
